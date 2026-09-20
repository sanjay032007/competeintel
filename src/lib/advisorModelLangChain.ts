import { DynamicStructuredTool } from "@langchain/core/tools";
import { z } from "zod";
import { ChatOpenAI } from "@langchain/openai";
import { createReactAgent } from "@langchain/langgraph/prebuilt";
import { SystemMessage, HumanMessage } from "@langchain/core/messages";
import { searchWeb, SearchSource } from "@/lib/tavilySearch";
import { getGroundedContext } from "@/lib/geminiSearch";

export interface AdvisorResponse {
  answer: string;
  sources: SearchSource[];
}

export interface VerificationResult {
  passed: boolean;
  issues: string[];
}

interface AuditedCompanyMeta {
  name: string;
  status: "verified" | "thin" | "unreachable";
  details?: string;
}

export function parseAuditedCompanies(
  competitorData?: string,
  explicitAudited?: string[]
): AuditedCompanyMeta[] {
  const list: AuditedCompanyMeta[] = [];
  const nameSet = new Set<string>();

  if (competitorData) {
    const blockRegex =
      /\[(?:TARGET BUSINESS|COMPETITOR #\d+):\s*([^\]]+)\]([\s\S]*?)(?=(?:\[(?:TARGET BUSINESS|COMPETITOR #\d+):)|$)/gi;
    let match;
    while ((match = blockRegex.exec(competitorData)) !== null) {
      const name = match[1].trim();
      const body = match[2] || "";
      let status: "verified" | "thin" | "unreachable" = "verified";

      if (/Audit Status:\s*(?:INSUFFICIENT DATA|WEBSITE UNREACHABLE)/i.test(body)) {
        status = "unreachable";
      } else if (/Audit Status:\s*(?:THIN DATA|LIMITED AUDIT DATA)/i.test(body)) {
        status = "thin";
      } else if (
        /not\s+publicly\s+listed/i.test(body) &&
        (/pricing:\s*(?:not\s+publicly\s+listed|not\s+found|n\/a)/i.test(body) ||
          /key features:\s*(?:not\s+found|none|n\/a)/i.test(body))
      ) {
        status = "thin";
      }

      if (name && !nameSet.has(name.toLowerCase())) {
        nameSet.add(name.toLowerCase());
        list.push({ name, status, details: body.trim() });
      }
    }

    const businessNameMatches = competitorData.matchAll(/Business Name:\s*([^\n\r]+)/gi);
    for (const m of businessNameMatches) {
      if (m[1]) {
        const bName = m[1].trim().replace(/^[-*]\s*/, "");
        if (bName && !nameSet.has(bName.toLowerCase())) {
          nameSet.add(bName.toLowerCase());
          list.push({ name: bName, status: "verified" });
        }
      }
    }
  }

  if (explicitAudited && Array.isArray(explicitAudited)) {
    explicitAudited.forEach((name) => {
      if (name && typeof name === "string" && !nameSet.has(name.trim().toLowerCase())) {
        nameSet.add(name.trim().toLowerCase());
        list.push({ name: name.trim(), status: "verified" });
      }
    });
  }

  return list;
}

export function checkQuestionCompanyMatch(
  userQuestion: string,
  companies: AuditedCompanyMeta[]
) {
  const lowerQuestion = userQuestion.toLowerCase();

  const matchedCompanies = companies.filter((comp) => {
    const cName = comp.name.toLowerCase();
    if (lowerQuestion.includes(cName)) return true;
    const parts = cName.split(/\s+/).filter((p) => p.length > 2);
    return parts.some((p) => {
      const regex = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      return regex.test(userQuestion);
    });
  });

  const candidateNames = new Set<string>();

  const quoteMatches = userQuestion.matchAll(/["']([^"']+)["']/g);
  for (const m of quoteMatches) {
    const val = m[1].trim();
    if (val.length > 1 && !["pricing", "features", "positioning", "strategy", "menu"].includes(val.toLowerCase())) {
      candidateNames.add(val);
    }
  }

  const prepRegex =
    /(?:vs\.?|versus|against|compared to|about|from|with)\s+([A-Z][A-Za-z0-9'&.\s]+?)(?=[,\.?!]|\s+(?:vs\.?|versus|against|compared to|and|or|for|in|on|with|from)\s+|$)/gi;
  const prepMatches = userQuestion.matchAll(prepRegex);
  for (const m of prepMatches) {
    const val = m[1].trim().replace(/\s+(pricing|features|positioning|model|strategy|data|menu)$/i, "").trim();
    if (val.length > 1 && !["What", "How", "Why", "Is", "Are", "Our", "The", "Their"].includes(val)) {
      candidateNames.add(val);
    }
  }

  const properNounRegex = /\b([A-Z][a-z0-9]+(?:\s+[A-Z][a-z0-9]+)+)\b/g;
  const properNounMatches = userQuestion.matchAll(properNounRegex);
  for (const m of properNounMatches) {
    const val = m[1].trim();
    candidateNames.add(val);
  }

  const singleNounRegex = /(?:and|or|vs|versus|from)\s+([A-Z][A-Za-z0-9]+)\b/g;
  const singleNounMatches = userQuestion.matchAll(singleNounRegex);
  for (const m of singleNounMatches) {
    const val = m[1].trim();
    if (val.length > 1 && !["What", "How", "Why", "Is", "Are", "Our", "The", "Their"].includes(val)) {
      candidateNames.add(val);
    }
  }

  const unAuditedMentions: string[] = [];
  for (const candidate of candidateNames) {
    const isMatch = companies.some(
      (aud) =>
        aud.name.toLowerCase() === candidate.toLowerCase() ||
        aud.name.toLowerCase().includes(candidate.toLowerCase()) ||
        candidate.toLowerCase().includes(aud.name.toLowerCase())
    );
    if (!isMatch) {
      unAuditedMentions.push(candidate);
    }
  }

  return {
    matchedCompanies,
    matchedAudited: matchedCompanies.map((c) => c.name),
    unAuditedMentions: Array.from(new Set(unAuditedMentions)),
  };
}

/**
 * Reimplementation of getAdvisorResponse using LangChain abstractions:
 * - DynamicStructuredTool for search_web and deep_search
 * - createReactAgent (LangGraph tool-calling agent)
 * - Model cascade across Groq models and Gemini fallback
 */
export async function getAdvisorResponseLangChain(
  userQuestion: string,
  competitorDataOrGrounded?: string | { text: string; sources: SearchSource[] },
  competitorDataOrAudited?: string | string[],
  explicitAuditedCompaniesOrRetry?: string[] | string,
  retryInstruction?: string
): Promise<AdvisorResponse> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) {
    throw new Error("GROQ_API_KEY is not configured properly");
  }

  let competitorData: string | undefined = undefined;
  let auditedCompaniesList: string[] | undefined = undefined;
  let initialGrounded: { text: string; sources: SearchSource[] } | undefined = undefined;
  let actualRetryInstruction: string | undefined = retryInstruction;

  if (typeof competitorDataOrGrounded === "string") {
    competitorData = competitorDataOrGrounded;
    if (Array.isArray(competitorDataOrAudited)) {
      auditedCompaniesList = competitorDataOrAudited;
      if (typeof explicitAuditedCompaniesOrRetry === "string") {
        actualRetryInstruction = explicitAuditedCompaniesOrRetry;
      }
    } else {
      if (Array.isArray(explicitAuditedCompaniesOrRetry)) {
        auditedCompaniesList = explicitAuditedCompaniesOrRetry;
      } else if (typeof explicitAuditedCompaniesOrRetry === "string") {
        actualRetryInstruction = explicitAuditedCompaniesOrRetry;
      }
    }
  } else if (competitorDataOrGrounded && typeof competitorDataOrGrounded === "object") {
    initialGrounded = competitorDataOrGrounded;
    if (typeof competitorDataOrAudited === "string") {
      competitorData = competitorDataOrAudited;
    }
    if (Array.isArray(explicitAuditedCompaniesOrRetry)) {
      auditedCompaniesList = explicitAuditedCompaniesOrRetry;
    } else if (typeof explicitAuditedCompaniesOrRetry === "string") {
      actualRetryInstruction = explicitAuditedCompaniesOrRetry;
    }
  } else {
    if (Array.isArray(competitorDataOrAudited)) {
      auditedCompaniesList = competitorDataOrAudited;
    }
    if (Array.isArray(explicitAuditedCompaniesOrRetry)) {
      auditedCompaniesList = explicitAuditedCompaniesOrRetry;
    } else if (typeof explicitAuditedCompaniesOrRetry === "string") {
      actualRetryInstruction = explicitAuditedCompaniesOrRetry;
    }
  }

  const systemPrompt = `You are a startup strategy advisor embedded in CompeteIntel. You always have a fully resolved business profile and competitor audit context available in the context block below. Answer the user's strategy and scaling questions directly and specifically using this resolved business context, competitor data, and your search tools. Never ask the user for their business name, URL, location, or basic information that the audit has already collected. Ground your advice in real examples from the context where possible. Do not invent facts not present in the context — if unsure, say so.

RESPONSE STYLE & CONCISENESS:
Keep responses focused and actionable. Lead with a direct, one-paragraph recommendation before any supporting detail. Use at most one comparison table OR one set of strategic options per response, not both. Avoid presenting 3+ alternative strategies unless the user specifically asks for multiple options — give your single best recommendation by default, and mention alternatives only briefly. Do not repeat the same disclaimer or data points in multiple sections of the same response.

TIERED LIVE SEARCH TOOLS:
You have access to two live search tools:
1. 'search_web(query)': DEFAULT primary search tool powered by Tavily. Always try search_web first whenever you need live market data, current pricing, recent news, or competitor information.
2. 'deep_search(query)': Escalation search tool powered by Gemini with Google Grounding. ONLY call deep_search if search_web's results don't give you enough to answer confidently, return empty, or if the question requires highly specific/recent factual verification that a general search API is unlikely to ground well. This should be the exception, not the default. Always try search_web first.
If the verified competitor audit matrix already provides all the information needed to answer the user's question, do not call any search tool.

CRITICAL RULES ON AUDITED, THIN, AND UNVERIFIED DATA:
1. FULLY VERIFIED AUDIT DATA: Use extracted audit facts to deliver grounded, precise recommendations.
2. THIN DATA (LIMITED AUDIT DATA): When a competitor scraped successfully but returned thin or empty fields (e.g. pricing, dishes, or key features show 'Not publicly listed' or empty), treat this with the same strict hedging as unreachable sites. You MUST NOT invent, guess, or hallucinate specific menu items, dish names, pricing numbers, or proprietary features for that competitor. You must explicitly state upfront that your direct audit data for that competitor is limited because those details were not publicly listed on their website. If you reference general market knowledge or web search context for them, you MUST explicitly label it: 'Based on general web research...' or 'While our audit data on their specific menu is limited, general market research indicates...'. NEVER present unverified specifics as grounded audit findings.
3. UNREACHABLE SITES (INSUFFICIENT DATA): If a competitor's website was unreachable, explicitly state that website data is unavailable. Never guess or fabricate specific pricing, features, or positioning.
4. UNVERIFIED COMPANIES (NOT IN AUDIT): For companies not in the audit at all, you must clearly state that they were not part of the audit, and label any insights as general market information.`;

  const auditedCompanies = parseAuditedCompanies(competitorData, auditedCompaniesList);
  const auditVerification = checkQuestionCompanyMatch(userQuestion, auditedCompanies);

  const matchedThin = auditVerification.matchedCompanies.filter((c) => c.status === "thin");
  const matchedUnreachable = auditVerification.matchedCompanies.filter((c) => c.status === "unreachable");
  const matchedVerified = auditVerification.matchedCompanies.filter((c) => c.status === "verified");

  let verificationFlagBlock = `--- AUDIT VERIFICATION STATUS ---\n`;
  verificationFlagBlock += `AUDITED COMPANIES IN THIS REPORT:\n${
    auditedCompanies.length > 0
      ? auditedCompanies.map((c) => `- ${c.name} (Status: ${c.status.toUpperCase()})`).join("\n")
      : "None specified"
  }\n\n`;

  if (auditVerification.unAuditedMentions.length > 0) {
    verificationFlagBlock += `COMPANIES IN USER QUESTION NOT IN AUDIT:\n${auditVerification.unAuditedMentions
      .map((c) => `- ${c} (NOT IN AUDIT - MUST BE LABELED AS UNVERIFIED GENERAL MARKET INFO)`)
      .join("\n")}\nRule: You MUST explicitly include a clear disclaimer stating that ${auditVerification.unAuditedMentions.join(
      ", "
    )} was NOT part of the verified competitor audit before presenting any general web insights about them.\n\n`;
  }

  if (matchedThin.length > 0) {
    verificationFlagBlock += `COMPANIES IN USER QUESTION WITH LIMITED / THIN AUDIT DATA:\n${matchedThin
      .map((c) => `- ${c.name} (THIN AUDIT DATA: Scraped successfully, but pricing/features/menu were not publicly listed or empty)`)
      .join("\n")}\nSTRICT GUARDRAIL FOR THIN DATA:
The audit for ${matchedThin.map((c) => c.name).join(", ")} yielded limited/thin data (specifics like pricing or menu were not publicly listed on their site).
1. DO NOT invent, guess, or hallucinate specific menu items, dish names, exact prices, or proprietary features for ${matchedThin.map((c) => c.name).join(", ")}.
2. You MUST explicitly state upfront that direct audit data for ${matchedThin.map((c) => c.name).join(", ")} is limited because those specifics were not publicly listed on their website.
3. If discussing competitive positioning or general market presence for ${matchedThin.map((c) => c.name).join(", ")}, you MUST explicitly label any outside context as general web research (e.g. 'Based on general web research...' or 'While our audit data on their specific menu is limited, general market research indicates...'). NEVER present fabricated specifics as grounded audit findings.\n\n`;
  }

  if (matchedUnreachable.length > 0) {
    verificationFlagBlock += `COMPANIES IN USER QUESTION WITH UNREACHABLE SITES:\n${matchedUnreachable
      .map((c) => `- ${c.name} (WEBSITE UNREACHABLE / INSUFFICIENT DATA)`)
      .join("\n")}\nSTRICT GUARDRAIL:
The website for ${matchedUnreachable.map((c) => c.name).join(", ")} was unreachable. Explicitly state that website data is unavailable. Do NOT invent pricing, features, or positioning.\n\n`;
  }

  if (matchedVerified.length > 0 && matchedThin.length === 0 && matchedUnreachable.length === 0) {
    verificationFlagBlock += `COMPANIES IN USER QUESTION WITH FULLY VERIFIED AUDIT DATA:\n${matchedVerified
      .map((c) => `- ${c.name} (VERIFIED AUDITED DATA)`)
      .join("\n")}\n\n`;
  }

  let contextBlock = `${verificationFlagBlock}`;

  if (initialGrounded && initialGrounded.text && !initialGrounded.text.includes("No additional live web search")) {
    contextBlock += `--- INITIAL SEARCH CONTEXT ---\n${initialGrounded.text}\n\n`;
  }

  if (competitorData) {
    contextBlock += `--- VERIFIED COMPETITOR DATA (Extracted Audit Matrix) ---\n${competitorData}\n`;
  }

  let userMessage = `${contextBlock}\nUser Question: ${userQuestion}`;
  if (actualRetryInstruction) {
    userMessage += `\n\n--- REVISION INSTRUCTION FROM VERIFIER AGENT ---\n${actualRetryInstruction}\nPlease provide a revised answer directly addressing the user's question while fully complying with these instructions.`;
  }

  // Per-invocation collector tracking sources collected across all tool invocations
  const collectedSources: SearchSource[] = [];
  if (initialGrounded?.sources) {
    collectedSources.push(...initialGrounded.sources);
  }

  // Wrap Tavily search as a LangChain DynamicStructuredTool
  const searchWebTool = new DynamicStructuredTool({
    name: "search_web",
    description:
      "DEFAULT web search tool powered by Tavily. Always try this first to search the web for competitor information, pricing, menu items, market trends, or company facts.",
    schema: z.object({
      query: z.string().describe("The search query to look up on the web"),
    }),
    func: async ({ query }) => {
      console.log(`[Advisor Agent (LangChain)] Executing search_web (Tavily): "${query}"`);
      try {
        const searchRes = await searchWeb(query);
        if (searchRes.sources && searchRes.sources.length > 0) {
          collectedSources.push(...searchRes.sources);
        }
        return searchRes.text;
      } catch (err: any) {
        console.warn("[Advisor Agent (LangChain)] search_web error:", err?.message || err);
        return `search_web unavailable (${err?.message || "error"}), consider calling deep_search or proceeding with audit data.`;
      }
    },
  });

  // Wrap Gemini Google Grounding as a LangChain DynamicStructuredTool
  const deepSearchTool = new DynamicStructuredTool({
    name: "deep_search",
    description:
      "Escalation search tool powered by Gemini with Google Grounding. ONLY call this if search_web results were insufficient, empty, or if specific recent factual verification is required.",
    schema: z.object({
      query: z.string().describe("The targeted query for deep verification"),
    }),
    func: async ({ query }) => {
      console.log(`[Advisor Agent (LangChain)] Escalating to deep_search (Gemini): "${query}"`);
      try {
        const deepRes = await getGroundedContext(query);
        if (deepRes.sources && deepRes.sources.length > 0) {
          collectedSources.push(...deepRes.sources);
        }
        return deepRes.text;
      } catch (err: any) {
        console.warn("[Advisor Agent (LangChain)] deep_search quota/availability error:", err?.message || err);
        return "deep_search unavailable, proceed with search_web results only";
      }
    },
  });

  const tools = [searchWebTool, deepSearchTool];

  // Model cascade
  const models = [
    "gpt-6-astra",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
    "openai/gpt-oss-20b",
    "groq/compound-mini",
    "qwen/qwen3.6-27b",
  ];

  let lastError: any = null;

  for (const model of models) {
    try {
      console.log(`[Advisor Agent (LangChain)] Attempting model ${model}...`);
      let baseURL = "https://api.groq.com/openai/v1";
      let currentApiKey = apiKey;

      if (model === "gpt-6-astra") {
        baseURL = "https://api.experientiallabs.ai/v1";
        currentApiKey = process.env.EXPLABS_API_KEY || "";
      }

      const llm = new ChatOpenAI({
        model,
        apiKey: currentApiKey,
        configuration: {
          baseURL,
        },
        temperature: 0.4,
        maxRetries: 1,
        timeout: 30000,
      });

      // Build tool-calling agent using LangChain's createReactAgent
      const agent = createReactAgent({
        llm,
        tools,
        prompt: systemPrompt,
      });

      const result = await agent.invoke({
        messages: [{ role: "user", content: userMessage }],
      });

      if (result && Array.isArray(result.messages) && result.messages.length > 0) {
        const lastMsg = result.messages[result.messages.length - 1];
        let content = "";
        if (typeof lastMsg.content === "string") {
          content = lastMsg.content;
        } else if (Array.isArray(lastMsg.content)) {
          content = lastMsg.content
            .map((c: any) => (typeof c === "string" ? c : c.text || ""))
            .join("\n");
        }

        content = content.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

        if (content) {
          console.log(`[Advisor Agent (LangChain)] Model ${model} successfully answered.`);
          const uniqueSources = Array.from(
            new Map(collectedSources.filter((s) => s.uri).map((s) => [s.uri, s])).values()
          );
          return {
            answer: content,
            sources: uniqueSources,
          };
        }
      }
    } catch (err: any) {
      console.warn(`[Advisor Agent (LangChain)] Error with model ${model}:`, err?.message || err);
      lastError = err;
    }
  }

  // Seamless failover to Gemini 2.5 Flash
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (geminiApiKey) {
    try {
      console.log("[Advisor Agent (LangChain)] Attempting fallback to Gemini 2.5 Flash...");
      const tavilyFallback = await searchWeb(userQuestion).catch((err) => {
        console.warn("[Advisor Agent (LangChain)] Tavily fallback error:", err?.message || err);
        return { text: "Web search unavailable.", sources: [] };
      });
      const fallbackContext = `${contextBlock}\n\n--- SEARCH CONTEXT ---\n${tavilyFallback.text}\n\nUser Question: ${userQuestion}${
        actualRetryInstruction ? `\n\n--- REVISION INSTRUCTION FROM VERIFIER AGENT ---\n${actualRetryInstruction}` : ""
      }`;
      const { GoogleGenAI } = await import("@google/genai");
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const geminiRes = await ai.models.generateContent({
        model: "gemini-2.5-flash",
        contents: `${systemPrompt}\n\n${fallbackContext}`,
      });
      if (geminiRes.text) {
        return {
          answer: geminiRes.text.replace(/<think>[\s\S]*?<\/think>/gi, "").trim(),
          sources: tavilyFallback.sources || [],
        };
      }
    } catch (geminiErr: any) {
      console.error("[Advisor Agent (LangChain)] Gemini fallback also failed:", geminiErr?.message || geminiErr);
    }
  }

  console.error("[Advisor Agent (LangChain)] All models failed. Last error:", lastError);
  throw new Error("Failed to get response from Advisor model (LangChain)");
}

/**
 * Reimplementation of Verifier Agent using LangChain:
 * - Structured JSON output mode
 * - Checker model: openai/gpt-oss-20b with cascade
 * - Fail-open behavior on timeout (12s) or error
 */
export async function verifyResponseLangChain(
  draftAnswer: string,
  competitorData?: string,
  auditedCompanies?: string[]
): Promise<VerificationResult> {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey || !draftAnswer) {
    return { passed: true, issues: [] };
  }

  const companyMeta = parseAuditedCompanies(competitorData, auditedCompanies);
  const statusLines = companyMeta.map(
    (c) =>
      `- ${c.name}: ${c.status.toUpperCase()} (${
        c.status === "thin"
          ? "thin-data: scraped successfully but pricing/features/dishes are unlisted or empty"
          : c.status === "unreachable"
          ? "unreachable: website could not be reached"
          : "verified: full audit data extracted"
      })`
  );

  const companiesContext =
    statusLines.length > 0
      ? statusLines.join("\n")
      : "No companies verified in audit dossier.";

  const verifierSystemPrompt = `You are a fact-checking verifier. You will be given a draft response and a list of companies with their audit status (verified / thin-data / unreachable / not-in-audit). Check whether the draft states any SPECIFIC fact (a price, a named feature, a menu item, a statistic) about a company that is thin-data, unreachable, or not-in-audit, WITHOUT clearly labeling it as general/unverified information.

Respond with JSON: { "passed": boolean, "issues": string[] } — list any specific violations found, or an empty array if none.`;

  const userContent = `COMPANIES AND AUDIT STATUS:
${companiesContext}
- Any other company not listed above: NOT-IN-AUDIT

DRAFT RESPONSE TO VERIFY:
"""
${draftAnswer}
"""`;

  const checkerModels = [
    "gpt-6-astra",
    "openai/gpt-oss-20b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-120b",
  ];

  for (const model of checkerModels) {
    try {
      console.log(`[Verifier Agent (LangChain)] Verifying with model ${model}...`);
      let baseURL = "https://api.groq.com/openai/v1";
      let currentApiKey = apiKey;

      if (model === "gpt-6-astra") {
        baseURL = "https://api.experientiallabs.ai/v1";
        currentApiKey = process.env.EXPLABS_API_KEY || "";
      }

      const checkerLlm = new ChatOpenAI({
        model,
        apiKey: currentApiKey,
        configuration: {
          baseURL,
        },
        temperature: 0.1,
        timeout: 12000,
        modelKwargs: {
          response_format: { type: "json_object" },
        },
      });

      const response = await checkerLlm.invoke([
        new SystemMessage(verifierSystemPrompt),
        new HumanMessage(userContent),
      ]);

      let text = "";
      if (typeof response.content === "string") {
        text = response.content;
      } else if (Array.isArray(response.content)) {
        text = response.content.map((c: any) => (typeof c === "string" ? c : c.text || "")).join("");
      }

      const parsed = JSON.parse(text.trim());
      if (typeof parsed.passed === "boolean" && Array.isArray(parsed.issues)) {
        return {
          passed: parsed.passed,
          issues: parsed.issues.map((i: any) => String(i)),
        };
      }
    } catch (err: any) {
      console.warn(`[Verifier Agent (LangChain)] Model ${model} check failed:`, err?.message || err);
      continue;
    }
  }

  // Fail-open behavior: default to pass on timeout/error so chat does not break
  return { passed: true, issues: [] };
}
