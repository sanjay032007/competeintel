import { z } from "zod";
import { searchWeb, type SearchSource } from "./tavilySearch";
import { getGroundedContext } from "./geminiSearch";
import { createNebiusChatCompletion, stripReasoning, type NebiusMessage } from "./nebius";
import { getModelsForRole, getToolCallMode } from "./nebiusConfig";
import { formatAuditProvenanceInventory } from "./hindsight/provenance";

export interface AdvisorResponse {
  answer: string;
  sources: SearchSource[];
}

function filterRelevantSources(
  answer: string,
  sources: SearchSource[],
  question?: string
): SearchSource[] {
  const unique = Array.from(
    new Map(sources.filter((s) => s.uri).map((s) => [s.uri, s])).values()
  );
  if (unique.length <= 2) return unique;

  const answerLower = answer.toLowerCase();
  const isPricingQuery = /pric|cost|plan|tier|subscri|billing|fee/i.test(
    `${question || ""} ${answer}`
  );

  const isUnrelatedAggregator = (url: string, title: string) =>
    /(youtube\.com|reddit\.com|medium\.com|linkedin\.com|quora\.com|g2\.com|capterra\.com|ai\s+audit|seo\s+audit|youtube\s+audit)/i.test(
      `${url} ${title}`
    );

  const scored = unique.map((s) => {
    const uriLower = s.uri.toLowerCase();
    const titleLower = (s.title || "").toLowerCase();
    let score = 0;
    if (answerLower.includes(uriLower)) score += 100;
    try {
      const host = new URL(s.uri).hostname.replace(/^www\./, "").toLowerCase();
      if (host && answerLower.includes(host)) score += 45;
    } catch {}
    if (isPricingQuery && /(pricing|plans?|billing|cost|rates?|shop|browse)/i.test(`${uriLower} ${titleLower}`)) {
      score += 35;
    }
    if (isUnrelatedAggregator(uriLower, titleLower) && !answerLower.includes(uriLower)) {
      score -= 60;
    }
    return { s, score };
  });

  const relevant = scored.filter((item) => item.score > 0).sort((a, b) => b.score - a.score);
  if (relevant.length > 0) {
    return relevant.slice(0, 6).map((item) => item.s);
  }
  return unique.filter((s) => !isUnrelatedAggregator(s.uri, s.title || "")).slice(0, 5);
}

export interface AuditedCompanyMeta {
  name: string;
  status: "verified" | "thin" | "unreachable";
  details?: string;
}

export function parseAuditedCompanies(competitorData?: string, explicitAudited?: string[]): AuditedCompanyMeta[] {
  const list: AuditedCompanyMeta[] = [];
  const nameSet = new Set<string>();

  if (competitorData) {
    // Match [TARGET BUSINESS: XYZ] or [COMPETITOR #1: XYZ] and capture block
    const blockRegex = /\[(?:TARGET BUSINESS|COMPETITOR #\d+):\s*([^\]]+)\]([\s\S]*?)(?=(?:\[(?:TARGET BUSINESS|COMPETITOR #\d+):)|$)/gi;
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

    // Match - Business Name: XYZ if not already captured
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

export function checkQuestionCompanyMatch(userQuestion: string, companies: AuditedCompanyMeta[]) {
  const lowerQuestion = userQuestion.toLowerCase();

  const matchedCompanies = companies.filter((comp) => {
    const cName = comp.name.toLowerCase();
    if (lowerQuestion.includes(cName)) return true;
    const parts = cName.split(/\s+/).filter((p) => p.length > 2);
    return parts.some((p) => {
      const regex = new RegExp(`\\b${p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, "i");
      return regex.test(userQuestion);
    });
  });

  // Extract candidate entity names mentioned in the question
  const candidateNames = new Set<string>();

  // 1. Quoted terms: "One Medical", 'Suki AI'
  const quoteMatches = userQuestion.matchAll(/["']([^"']+)["']/g);
  for (const m of quoteMatches) {
    const val = m[1].trim();
    if (val.length > 1 && !["pricing", "features", "positioning", "strategy", "menu"].includes(val.toLowerCase())) {
      candidateNames.add(val);
    }
  }

  // 2. Prepositions indicating comparison: vs, versus, against, compared to, like, about, from, with
  const prepRegex = /(?:vs\.?|versus|against|compared to|about|from|with)\s+([A-Z][A-Za-z0-9'&.\s]+?)(?=[,\.?!]|\s+(?:vs\.?|versus|against|compared to|and|or|for|in|on|with|from)\s+|$)/gi;
  const prepMatches = userQuestion.matchAll(prepRegex);
  for (const m of prepMatches) {
    const val = m[1].trim().replace(/\s+(pricing|features|positioning|model|strategy|data|menu)$/i, "").trim();
    if (val.length > 1 && !["What", "How", "Why", "Is", "Are", "Our", "The", "Their"].includes(val)) {
      candidateNames.add(val);
    }
  }

  // 3. Proper noun sequences (e.g. One Medical, Suki AI, Amazon Clinic)
  const properNounRegex = /\b([A-Z][a-z0-9]+(?:\s+[A-Z][a-z0-9]+)+)\b/g;
  const properNounMatches = userQuestion.matchAll(properNounRegex);
  for (const m of properNounMatches) {
    const val = m[1].trim();
    candidateNames.add(val);
  }

  // 4. Single capitalized brand words following comparison contexts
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
    unAuditedMentions: Array.from(new Set(unAuditedMentions))
  };
}

// Zod schemas for JSON-action tool calling mode
const JsonCallToolSchema = z.object({
  action: z.literal("call_tool"),
  tool_name: z.enum(["search_web", "deep_search"]),
  parameters: z.object({
    query: z.string().min(1),
  }),
});

const JsonFinalAnswerSchema = z.object({
  action: z.literal("final_answer"),
  answer: z.string().min(1),
});

const JsonActionSchema = z.discriminatedUnion("action", [
  JsonCallToolSchema,
  JsonFinalAnswerSchema,
]);

export async function getAdvisorResponse(
  userQuestion: string,
  competitorDataOrGrounded?: string | { text: string; sources: SearchSource[] },
  competitorDataOrAudited?: string | string[],
  explicitAuditedCompaniesOrRetry?: string[] | string,
  retryInstruction?: string,
  historicalMemoryContext?: string,
  detectedChangesContext?: string,
  feedbackContext?: string,
  conversationHistoryContext?: string
): Promise<AdvisorResponse> {
  // Normalize parameters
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

  const toolCallMode = getToolCallMode();

  let systemPrompt = `You are a startup strategy advisor embedded in CompeteIntel. You always have a fully resolved business profile and competitor audit context available in the context block below. Answer the user's strategy and scaling questions directly and specifically using this resolved business context, competitor data, and your search tools. Never ask the user for their business name, URL, location, or basic information that the audit has already collected. Ground your advice in real examples from the context where possible. Do not invent facts not present in the context — if unsure, say so.

RESPONSE STYLE & CONCISENESS:
Keep responses focused and actionable. Lead with a direct, one-paragraph recommendation before any supporting detail. Use at most one comparison table OR one set of strategic options per response, not both. Avoid presenting 3+ alternative strategies unless the user specifically asks for multiple options — give your single best recommendation by default, and mention alternatives only briefly. Do not repeat the same disclaimer or data points in multiple sections of the same response.

TIERED LIVE SEARCH TOOLS:
You have access to two live search tools:
1. 'search_web(query)': DEFAULT primary search tool powered by Tavily. Always try search_web first whenever you need live market data, current pricing, recent news, or competitor information.
2. 'deep_search(query)': Escalation search tool powered by Gemini with Google Grounding. ONLY call deep_search if search_web's results don't give you enough to answer confidently, return empty, or if the question requires highly specific/recent factual verification that a general search API is unlikely to ground well. This should be the exception, not the default. Always try search_web first.
If the verified competitor audit matrix already provides all the information needed to answer the user's question, do not call any search tool.

CRITICAL RULES ON AUDITED, THIN, AND UNVERIFIED DATA:
1. FULLY VERIFIED AUDIT DATA: Use extracted audit facts to deliver grounded, precise recommendations.
2. THIN DATA (LIMITED AUDIT DATA): When a competitor scraped successfully but returned thin or empty fields (e.g. pricing, dishes, or key features show 'Not publicly listed' or empty), treat this with the same strict hedging as unreachable sites. You MUST NOT invent, guess, or hallucinate specific menu items, dish names, pricing numbers, or proprietary features for that competitor. State plainly that "the audit did not capture prices/features for [Competitor]" and qualify any conclusions — NEVER treat missing extracted data as proof that public prices or features do not exist on their website. If you reference general market knowledge or web search context for them, you MUST explicitly label it: 'Based on general web research...' or 'While the audit did not capture their pricing/details, external web research indicates...'. NEVER present unverified specifics as grounded audit findings.
3. UNREACHABLE SITES (INSUFFICIENT DATA): If a competitor's website was unreachable, explicitly state that website data is unavailable. Never guess or fabricate specific pricing, features, or positioning.
4. UNVERIFIED COMPANIES (NOT IN AUDIT): For companies not in the audit at all, you must clearly state that they were not part of the audit, and label any insights as general market information.
5. HISTORICAL COMPETITOR MEMORIES (Hindsight): When HISTORICAL COMPETITOR MEMORIES or DETECTED COMPETITOR CHANGES are provided, use them to explain what changed, identify trends, explain strategic implications, and recommend actionable responses. When asked what you remember from Hindsight / past audits, cite ONLY actual records listed under HISTORICAL COMPETITOR MEMORIES (including their Memory/Document ID, competitor name, observation recorded timestamp, and source URLs). Explicitly distinguish when an observation was recorded from when the underlying event occurred. NEVER construct a Hindsight memory or company-history timeline from external web search. If no relevant Hindsight memory exists, explicitly state so.
6. USER FEEDBACK & PREFERENCES: When USER FEEDBACK & PREFERENCES are provided, respect prior user corrections, avoid repeating recommendations the user explicitly marked not helpful/rejected, and clearly distinguish user preferences from verified competitor facts.
7. EVIDENCE PROVENANCE & AUDIT GAPS:
   - AUDIT VS. EXTERNAL RESEARCH: Only facts explicitly present in EXTRACTED COMPETITOR AUDIT MATRIX / AUDIT PROVENANCE & MISSING FIELDS INVENTORY may be labeled as Verified Audit Data (citing their audit source URLs/domains). Any facts obtained from search_web (Tavily) or deep_search (Google Grounding) MUST be labeled External Web Research with their URLs, never as audit data. When citing sources for pricing claims, cite the exact audited pricing page or search result that actually contains that pricing — never attach unrelated articles.
   - EVIDENCE-BACKED RECOMMENDATIONS: Separate Verified Audit Facts, Historical Observations, External Web Research, and Strategic Inferences/Assumptions. Never claim recommendations or inferences are verified competitor facts.
   - MISSING AUDIT INFORMATION: When asked what information is missing, inspect AUDIT PROVENANCE & MISSING FIELDS INVENTORY and report ONLY the actual missing/unlisted fields and source coverage gaps. Distinguish missing/unlisted extraction data from verified absence of a product or feature. Never invent audit gaps.
- COMPANY / DOMAIN MISMATCH RULE: If a competitor's extracted domain or products do not match the expected company/category (for example, unrelated cleaning products extracted for a dairy brand), LEAD IMMEDIATELY with the mismatch warning (NEVER open with "Yes") and state clearly that those extracted prices/features must be discarded.
   - MEMORY INFLUENCE ATTRIBUTION: Only cite a memory ID as influencing a recommendation if it actually appeared in HISTORICAL COMPETITOR MEMORIES, DETECTED COMPETITOR CHANGES, or USER FEEDBACK & PREFERENCES and directly informed that recommendation. Include its ID, timestamp, source URLs, and which recommendation it influenced.`;

  if (toolCallMode === "json") {
    systemPrompt += `\n\nTOOL CALLING IN JSON ACTION MODE:
You do not have native tool calling available in this mode. Whenever you need live market data or verification, output a SINGLE JSON object with the following schema and NO OTHER TEXT:
{"action": "call_tool", "tool_name": "search_web" | "deep_search", "parameters": {"query": "<search query string>"}}

When you have obtained sufficient context or already have sufficient audit data to deliver your final recommendation, output a SINGLE JSON object with:
{"action": "final_answer", "answer": "<your complete strategic advisory response formatted in markdown>"}`;
  }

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

  const auditProvenanceInventory = formatAuditProvenanceInventory(competitorData);
  if (auditProvenanceInventory) {
    contextBlock += `\n${auditProvenanceInventory}\n`;
  }

  if (competitorData) {
    contextBlock += `\n--- VERIFIED COMPETITOR DATA (Extracted Audit Matrix) ---\n${competitorData}\n`;
  }

  if (historicalMemoryContext && historicalMemoryContext.trim()) {
    contextBlock += `\n${historicalMemoryContext.trim()}\n`;
  }

  if (detectedChangesContext && detectedChangesContext.trim()) {
    contextBlock += `\n${detectedChangesContext.trim()}\n`;
  }

  if (feedbackContext && feedbackContext.trim()) {
    contextBlock += `\n${feedbackContext.trim()}\n`;
  }

  if (conversationHistoryContext && conversationHistoryContext.trim()) {
    contextBlock += `\n--- PREVIOUS CONVERSATION HISTORY (Remember user constraints, facts, and preferences stated earlier in this chat) ---\n${conversationHistoryContext.trim()}\n`;
  }

  let userMessage = `${contextBlock}\nUser Question: ${userQuestion}`;
  if (actualRetryInstruction) {
    userMessage += `\n\n--- REVISION INSTRUCTION FROM VERIFIER AGENT ---\n${actualRetryInstruction}\nPlease provide a revised answer directly addressing the user's question while fully complying with these instructions.`;
  }

  const nativeTools = [
    {
      type: "function",
      function: {
        name: "search_web",
        description: "DEFAULT web search tool powered by Tavily. Always try this first to search the web for competitor information, pricing, menu items, market trends, or company facts.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The search query to look up on the web"
            }
          },
          required: ["query"]
        }
      }
    },
    {
      type: "function",
      function: {
        name: "deep_search",
        description: "Escalation search tool powered by Gemini with Google Grounding. ONLY call this if search_web results were insufficient, empty, or if specific recent factual verification is required.",
        parameters: {
          type: "object",
          properties: {
            query: {
              type: "string",
              description: "The targeted query for deep verification"
            }
          },
          required: ["query"]
        }
      }
    }
  ];

  let models: string[] = [];
  if (process.env.NEBIUS_API_KEY?.trim()) {
    try {
      models = getModelsForRole("advisor");
    } catch {
      models = [];
    }
  }

  const collectedSources: SearchSource[] = [];
  if (initialGrounded?.sources) {
    collectedSources.push(...initialGrounded.sources);
  }

  let lastError: any = null;

  for (const model of models) {
    try {
      const messages: NebiusMessage[] = [
        { role: "system", content: systemPrompt },
        { role: "user", content: userMessage },
      ];

      const maxTurns = 4;
      for (let turn = 0; turn < maxTurns; turn++) {
        if (toolCallMode === "json") {
          // --- JSON-Action Tool Calling Mode ---
          const chatRes = await createNebiusChatCompletion({
            model,
            role: "advisor",
            messages,
            temperature: 0.4,
            timeoutMs: 30000,
          });

          const rawContent = chatRes.content.trim();

          // Try parsing JSON action from content
          let parsedAction: z.infer<typeof JsonActionSchema> | null = null;
          try {
            // Strip code block fences if present
            const codeBlockMatch = rawContent.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
            const jsonText = codeBlockMatch ? codeBlockMatch[1] : rawContent;
            const parsed = JSON.parse(jsonText);
            const validated = JsonActionSchema.safeParse(parsed);
            if (validated.success) {
              parsedAction = validated.data;
            }
          } catch {
            // Not a JSON action
          }

          if (parsedAction) {
            if (parsedAction.action === "final_answer") {
              const uniqueSources = filterRelevantSources(
                parsedAction.answer,
                collectedSources,
                userQuestion
              );
              return {
                answer: parsedAction.answer,
                sources: uniqueSources,
              };
            }

            if (parsedAction.action === "call_tool") {
              const fnName = parsedAction.tool_name;
              const query = parsedAction.parameters.query;
              let toolOutput = "";

              if (fnName === "search_web") {
                console.log(`[Advisor Agent JSON] (${model}) Executing search_web (Tavily): "${query}"`);
                try {
                  const searchRes = await searchWeb(query);
                  toolOutput = searchRes.text;
                  if (searchRes.sources && searchRes.sources.length > 0) {
                    collectedSources.push(...searchRes.sources);
                  }
                } catch (searchErr: any) {
                  console.warn("[Advisor Agent JSON] search_web error:", searchErr?.message || searchErr);
                  toolOutput = `search_web unavailable (${searchErr?.message || "error"}), consider calling deep_search or proceeding with audit data.`;
                }
              } else if (fnName === "deep_search") {
                console.log(`[Advisor Agent JSON] (${model}) Escalating to deep_search (Gemini): "${query}"`);
                try {
                  const deepRes = await getGroundedContext(query);
                  toolOutput = deepRes.text;
                  if (deepRes.sources && deepRes.sources.length > 0) {
                    collectedSources.push(...deepRes.sources);
                  }
                } catch (deepErr: any) {
                  console.warn("[Advisor Agent JSON] deep_search quota/availability error:", deepErr?.message || deepErr);
                  toolOutput = "deep_search unavailable, proceed with search_web results only";
                }
              }

              messages.push({
                role: "assistant",
                content: JSON.stringify(parsedAction),
              });
              messages.push({
                role: "user",
                content: `[TOOL RESULT (${fnName})]:\n${toolOutput}\n\nPlease proceed to either request another tool or output your final_answer JSON object.`,
              });
              continue;
            }
          }

          // If content was not structured JSON, treat as final text response if substantive
          if (rawContent) {
            const uniqueSources = Array.from(
              new Map(collectedSources.filter((s) => s.uri).map((s) => [s.uri, s])).values()
            );
            return {
              answer: rawContent,
              sources: uniqueSources,
            };
          }

          break;
        } else {
          // --- Native Tool Calling Mode ---
          const chatRes = await createNebiusChatCompletion({
            model,
            role: "advisor",
            messages,
            temperature: 0.4,
            tools: nativeTools,
            tool_choice: "auto",
            timeoutMs: 30000,
          });

          // Handle tool calls
          if (chatRes.tool_calls && chatRes.tool_calls.length > 0) {
            messages.push({
              role: "assistant",
              content: chatRes.content || null,
              tool_calls: chatRes.tool_calls,
            });

            for (const toolCall of chatRes.tool_calls) {
              const fnName = toolCall.function?.name;
              let query = userQuestion;
              try {
                const parsed = JSON.parse(toolCall.function?.arguments || "{}");
                if (parsed.query && typeof parsed.query === "string") {
                  query = parsed.query.trim();
                }
              } catch {
                const match = toolCall.function?.arguments?.match(/"query":\s*"([^"]+)"/);
                if (match && match[1]) {
                  query = match[1];
                }
              }

              let toolOutput = "";

              if (fnName === "search_web") {
                console.log(`[Advisor Agent Native] (${model}) Executing search_web (Tavily): "${query}"`);
                try {
                  const searchRes = await searchWeb(query);
                  toolOutput = searchRes.text;
                  if (searchRes.sources && searchRes.sources.length > 0) {
                    collectedSources.push(...searchRes.sources);
                  }
                } catch (searchErr: any) {
                  console.warn("[Advisor Agent Native] search_web error:", searchErr?.message || searchErr);
                  toolOutput = `search_web unavailable (${searchErr?.message || "error"}), consider calling deep_search or proceeding with audit data.`;
                }
              } else if (fnName === "deep_search") {
                console.log(`[Advisor Agent Native] (${model}) Escalating to deep_search (Gemini): "${query}"`);
                try {
                  const deepRes = await getGroundedContext(query);
                  toolOutput = deepRes.text;
                  if (deepRes.sources && deepRes.sources.length > 0) {
                    collectedSources.push(...deepRes.sources);
                  }
                } catch (deepErr: any) {
                  console.warn("[Advisor Agent Native] deep_search quota/availability error:", deepErr?.message || deepErr);
                  toolOutput = "deep_search unavailable, proceed with search_web results only";
                }
              } else {
                toolOutput = "Unknown tool requested.";
              }

              messages.push({
                role: "tool",
                tool_call_id: toolCall.id,
                content: toolOutput,
              });
            }

            continue; // Model processes the tool results in next turn
          }

          // Final content returned
          const content = chatRes.content;
          if (content) {
            console.log(`[Advisor Agent] Model ${model} successfully answered with ${collectedSources.length} sources`);
            const uniqueSources = Array.from(
              new Map(collectedSources.filter((s) => s.uri).map((s) => [s.uri, s])).values()
            );

            return {
              answer: content,
              sources: uniqueSources,
            };
          }
        }
      }
    } catch (err: any) {
      console.warn(`[Advisor Agent] Error with Nebius model ${model}:`, err?.message || err);
      lastError = err;
    }
  }

  // Seamless failover to Gemini / Groq if Nebius is not configured or all Nebius models fail
  const geminiApiKey = process.env.GEMINI_API_KEY;
  if (geminiApiKey) {
    try {
      console.log("[Advisor Agent] Using Gemini / Groq cascade...");
      const tavilyFallback = await searchWeb(userQuestion).catch((err) => {
        console.warn("[Advisor Agent] Tavily fallback error:", err?.message || err);
        return { text: "Web search unavailable.", sources: [] };
      });
      const fallbackContext = `${contextBlock}\n\n--- SEARCH CONTEXT ---\n${tavilyFallback.text}\n\nUser Question: ${userQuestion}${
        actualRetryInstruction ? `\n\n--- REVISION INSTRUCTION FROM VERIFIER AGENT ---\n${actualRetryInstruction}` : ""
      }`;
      const { GoogleGenAI } = await import("@google/genai");
      const { generateContentWithModelFallback } = await import("./geminiFallback");
      const ai = new GoogleGenAI({ apiKey: geminiApiKey });
      const geminiRes = await generateContentWithModelFallback(ai, {
        contents: `${systemPrompt}\n\n${fallbackContext}`,
      });
      if (geminiRes.text) {
        return {
          answer: stripReasoning(geminiRes.text),
          sources: tavilyFallback.sources || [],
        };
      }
    } catch (geminiErr: any) {
      console.error("[Advisor] Gemini/Groq cascade also failed:", geminiErr?.message || geminiErr);
    }
  }

  console.error("All Advisor models failed. Last error:", lastError);
  throw new Error("Failed to get response from Advisor model: " + (lastError?.message || "Unknown error"));
}

export interface VerificationResult {
  passed: boolean;
  issues: string[];
}

/**
 * Verifier Agent running as a post-processing check on draft advisor responses.
 * Uses configured Nebius verifier models (VERIFIER_MODEL) to verify that specific facts
 * (prices, features, menu items, stats) about thin-data, unreachable, or un-audited
 * companies are clearly labeled as general/unverified information.
 *
 * Implements strict fail-open behavior: defaults to passed: true if verification times out or fails.
 */
export async function verifyResponse(
  draftAnswer: string,
  competitorData?: string,
  auditedCompanies?: string[],
  historicalMemoryContext?: string
): Promise<VerificationResult> {
  if (!draftAnswer) {
    return { passed: true, issues: [] };
  }

  let checkerModels: string[] = [];
  try {
    checkerModels = getModelsForRole("verifier");
  } catch (err: any) {
    console.warn("[Verifier Agent] Verifier models unconfigured, failing open:", err?.message || err);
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
${historicalMemoryContext && historicalMemoryContext.trim() ? `\nHISTORICAL MEMORY CONTEXT AVAILABLE TO ADVISOR:\n${historicalMemoryContext.trim()}\n` : ""}
DRAFT RESPONSE TO VERIFY:
"""
${draftAnswer}
"""`;

  for (const model of checkerModels) {
    try {
      const res = await createNebiusChatCompletion({
        model,
        role: "verifier",
        temperature: 0.1,
        response_format: { type: "json_object" },
        timeoutMs: 12000,
        messages: [
          { role: "system", content: verifierSystemPrompt },
          { role: "user", content: userContent },
        ],
      });

      const rawContent = res.content;
      const parsed = JSON.parse(rawContent);
      if (typeof parsed.passed === "boolean" && Array.isArray(parsed.issues)) {
        return {
          passed: parsed.passed,
          issues: parsed.issues.map((i: any) => String(i)),
        };
      }
    } catch (err: any) {
      console.warn(`[Verifier Agent] Model ${model} failed check:`, err?.message || err);
      continue;
    }
  }

  // If verifier call times out or encounters network issue, default to pass to avoid breaking chat
  return { passed: true, issues: [] };
}
