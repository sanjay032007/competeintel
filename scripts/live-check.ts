import { getNebiusCredentials, createNebiusChatCompletion, stripReasoning } from "../src/lib/nebius";
import { getModelsForRole } from "../src/lib/nebiusConfig";

interface TestCallResult {
  callType: string;
  model: string;
  latencyMs: number;
  promptTokens: number;
  completionTokens: number;
  totalTokens: number;
  status: "SUCCESS" | "FAILED";
  preview: string;
}

async function main() {
  console.log("\n========================================================");
  console.log(" Nebius Token Factory: Live Health & Benchmark Check");
  console.log("========================================================\n");

  // Verify credentials without printing secrets
  let credentials: { apiKey: string; baseUrl: string };
  try {
    credentials = getNebiusCredentials();
    console.log(`[Config] NEBIUS_BASE_URL: ${credentials.baseUrl}`);
    console.log(`[Config] NEBIUS_API_KEY:  [CONFIGURED - ${credentials.apiKey.length} chars, masked]`);
  } catch (err: any) {
    console.error("❌ Credential check failed:", err.message);
    console.log("Please ensure NEBIUS_API_KEY and NEBIUS_BASE_URL are exported in your environment.");
    process.exit(1);
  }

  // 1. Fetch available models from Nebius Token Factory API
  console.log("\n[1/4] Querying GET /models from Nebius Token Factory...");
  const modelsEndpoint = `${credentials.baseUrl}/models`;
  let availableModels: string[] = [];
  let nemotronModels: string[] = [];

  try {
    const startList = Date.now();
    const res = await fetch(modelsEndpoint, {
      method: "GET",
      headers: {
        "Authorization": `Bearer ${credentials.apiKey}`,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.timeout(15000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      throw new Error(`HTTP ${res.status} (${res.statusText}): ${errText}`);
    }

    const data = await res.json();
    availableModels = (data.data || []).map((m: any) => m.id);
    nemotronModels = availableModels.filter((id) => /nemotron/i.test(id) || /nvidia/i.test(id));

    console.log(`✓ Fetched ${availableModels.length} models in ${Date.now() - startList}ms.`);
    console.log("\nDetected NVIDIA Nemotron Models:");
    if (nemotronModels.length > 0) {
      nemotronModels.forEach((m) => console.log(`  - ${m}`));
    } else {
      console.log("  (None matching 'nemotron' or 'nvidia' found in catalog. Listing first 10 models:)");
      availableModels.slice(0, 10).forEach((m) => console.log(`  - ${m}`));
    }
  } catch (err: any) {
    console.error("❌ Failed to list models from Nebius API:", err.message);
    console.log("Aborting live verification check.");
    process.exit(1);
  }

  // Select target model for testing
  let targetModel = "";
  try {
    const configuredAdvisorModels = getModelsForRole("advisor");
    targetModel = configuredAdvisorModels[0];
  } catch {
    targetModel = nemotronModels[0] || availableModels[0];
  }

  console.log(`\nTarget benchmark model: ${targetModel}\n`);

  const results: TestCallResult[] = [];

  // 2. Test Plain Chat Completion
  console.log("[2/4] Executing plain chat completion...");
  try {
    const t0 = Date.now();
    const res = await createNebiusChatCompletion({
      model: targetModel,
      role: "advisor",
      temperature: 0.2,
      timeoutMs: 30000,
      messages: [
        {
          role: "system",
          content: "You are a concise competitive intelligence advisor. Answer in 1-2 direct sentences.",
        },
        {
          role: "user",
          content: "What is the primary defensibility factor for B2B vertical AI agents in 2026?",
        },
      ],
    });
    const latencyMs = Date.now() - t0;
    const clean = stripReasoning(res.content);

    results.push({
      callType: "Plain Text Call",
      model: targetModel,
      latencyMs,
      promptTokens: res.usage?.prompt_tokens ?? 0,
      completionTokens: res.usage?.completion_tokens ?? 0,
      totalTokens: res.usage?.total_tokens ?? 0,
      status: "SUCCESS",
      preview: clean.slice(0, 80).replace(/\n/g, " ") + "...",
    });
    console.log(`✓ Plain call succeeded in ${latencyMs}ms.`);
  } catch (err: any) {
    console.error("❌ Plain call failed:", err.message);
    results.push({
      callType: "Plain Text Call",
      model: targetModel,
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      status: "FAILED",
      preview: err.message.slice(0, 80),
    });
  }

  // 3. Test Native Tool Calling
  console.log("\n[3/4] Executing native tool-calling call...");
  try {
    const t0 = Date.now();
    const res = await createNebiusChatCompletion({
      model: targetModel,
      role: "advisor",
      temperature: 0.1,
      timeoutMs: 30000,
      tools: [
        {
          type: "function",
          function: {
            name: "search_web",
            description: "Search web for current competitor metrics",
            parameters: {
              type: "object",
              properties: {
                query: { type: "string" },
              },
              required: ["query"],
            },
          },
        },
      ],
      messages: [
        {
          role: "user",
          content: "Look up the latest pricing updates for CareFlow in 2026 using search_web.",
        },
      ],
    });
    const latencyMs = Date.now() - t0;
    const triggeredTools = (res.tool_calls || []).map((t) => t.function.name).join(", ");

    results.push({
      callType: "Native Tool Call",
      model: targetModel,
      latencyMs,
      promptTokens: res.usage?.prompt_tokens ?? 0,
      completionTokens: res.usage?.completion_tokens ?? 0,
      totalTokens: res.usage?.total_tokens ?? 0,
      status: "SUCCESS",
      preview: triggeredTools ? `Triggered: ${triggeredTools}` : `Direct answer (No tool triggered): ${res.content.slice(0, 50)}`,
    });
    console.log(`✓ Native tool call succeeded in ${latencyMs}ms (${triggeredTools ? "Tool triggered" : "No tool triggered"}).`);
  } catch (err: any) {
    console.error("❌ Native tool call failed:", err.message);
    results.push({
      callType: "Native Tool Call",
      model: targetModel,
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      status: "FAILED",
      preview: err.message.slice(0, 80),
    });
  }

  // 4. Test JSON Action Calling
  console.log("\n[4/4] Executing JSON-action call...");
  try {
    const t0 = Date.now();
    const res = await createNebiusChatCompletion({
      model: targetModel,
      role: "advisor",
      temperature: 0.1,
      timeoutMs: 30000,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: `You are in JSON action mode. If you need info, output: {"action": "call_tool", "tool_name": "search_web", "parameters": {"query": "..."}}. If answering, output: {"action": "final_answer", "answer": "..."}`,
        },
        {
          role: "user",
          content: "Provide a quick competitive assessment of EHR workflow integration.",
        },
      ],
    });
    const latencyMs = Date.now() - t0;
    const clean = stripReasoning(res.content);

    let parsedAction = "Unknown";
    try {
      const parsed = JSON.parse(clean);
      parsedAction = parsed.action || "JSON parsed without action key";
    } catch {
      parsedAction = "Invalid JSON returned";
    }

    results.push({
      callType: "JSON Action Call",
      model: targetModel,
      latencyMs,
      promptTokens: res.usage?.prompt_tokens ?? 0,
      completionTokens: res.usage?.completion_tokens ?? 0,
      totalTokens: res.usage?.total_tokens ?? 0,
      status: "SUCCESS",
      preview: `Action: ${parsedAction}`,
    });
    console.log(`✓ JSON action call succeeded in ${latencyMs}ms (${parsedAction}).`);
  } catch (err: any) {
    console.error("❌ JSON action call failed:", err.message);
    results.push({
      callType: "JSON Action Call",
      model: targetModel,
      latencyMs: 0,
      promptTokens: 0,
      completionTokens: 0,
      totalTokens: 0,
      status: "FAILED",
      preview: err.message.slice(0, 80),
    });
  }

  // Print Summary Table
  console.log("\n==========================================================================================================");
  console.log(" Live Benchmark Results Summary");
  console.log("==========================================================================================================");
  console.log(
    "| Call Type         | Status  | Latency (ms) | Prompt Tokens | Comp Tokens | Total Tokens | Preview / Details"
  );
  console.log(
    "|-------------------|---------|--------------|---------------|-------------|--------------|-----------------------------------"
  );
  results.forEach((r) => {
    const typeStr = r.callType.padEnd(17);
    const statusStr = r.status.padEnd(7);
    const latStr = String(r.latencyMs).padStart(12);
    const pStr = String(r.promptTokens).padStart(13);
    const cStr = String(r.completionTokens).padStart(11);
    const tStr = String(r.totalTokens).padStart(12);
    console.log(`| ${typeStr} | ${statusStr} | ${latStr} | ${pStr} | ${cStr} | ${tStr} | ${r.preview}`);
  });
  console.log("==========================================================================================================\n");
}

// Do not auto-run if imported; run when directly executed
if (process.argv[1]?.includes("live-check")) {
  main().catch((err) => {
    console.error("Fatal error during live check:", err);
    process.exit(1);
  });
}

export { main as runLiveCheck };
