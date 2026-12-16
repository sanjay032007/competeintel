import assert from "node:assert/strict";
import http from "node:http";
import { getCompetitorBankId } from "../src/lib/hindsight/client";
import { formatHistoricalMemoryContext, recallHistoricalContext } from "../src/lib/hindsight/recall";
import { getAdvisorResponse } from "../src/lib/advisorModel";

async function runTests() {
  console.log("=== Running Phase 3 Hindsight Recall Tests ===");

  // 1. Formatting separation test
  const formatted = formatHistoricalMemoryContext({
    memories: [
      {
        id: "mem-1",
        text: "Rival Cloud charged $79/mo Starter in Oct 2026.",
        type: "world",
        occurredAt: "2026-10-15T00:00:00Z",
        entities: ["Rival Cloud"],
      },
    ],
    reflectionSummary: "Rival Cloud raised Starter pricing from $79/mo to $129/mo between Oct and Dec 2026.",
  });
  assert.ok(formatted.includes("HISTORICAL COMPETITOR MEMORIES (Hindsight)"));
  assert.ok(formatted.includes("HISTORICAL TREND SYNTHESIS (Hindsight Reflect)"));
  assert.ok(formatted.includes("Rival Cloud charged $79/mo Starter in Oct 2026."));
  console.log("[PASS] Historical memory formatting keeps past facts clearly separated");

  // 2. Graceful fallback when unconfigured
  delete process.env.HINDSIGHT_API_KEY;
  delete process.env.HINDSIGHT_BASE_URL;
  const unconfigured = await recallHistoricalContext({
    userId: "user-123",
    workspaceKey: "Acme",
    question: "How has Rival Cloud pricing changed?",
    auditedCompanies: ["Rival Cloud"],
  });
  assert.equal(unconfigured.memories.length, 0);
  assert.equal(unconfigured.formattedContext, "");
  console.log("[PASS] Graceful fallback when Hindsight is unconfigured");

  // 3. Mock Hindsight + Mock Nebius server to prove recalled memories influence advisor prompt
  let recallBankRequested = "";
  let reflectBankRequested = "";
  let forceReflectError = false;
  let forceHindsightDown = false;
  let advisorReceivedUserPrompt = "";

  const mockServer = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const bodyStr = Buffer.concat(chunks).toString("utf-8");
      const url = req.url || "";

      // Mock Nebius Chat Completions endpoint
      if (url.endsWith("/chat/completions")) {
        const parsed = JSON.parse(bodyStr);
        advisorReceivedUserPrompt = parsed.messages?.find((m: any) => m.role === "user")?.content || "";
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id: "mock-chat-1",
            model: parsed.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content:
                    "Based on the current audit ($129/mo) and historical observation ($79/mo in Oct 2026), Rival Cloud increased pricing by $50/mo.",
                },
              },
            ],
            usage: { prompt_tokens: 120, completion_tokens: 30, total_tokens: 150 },
          })
        );
        return;
      }

      if (forceHindsightDown) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "Hindsight unavailable" }));
        return;
      }

      // Mock Hindsight recall
      if (req.method === "POST" && url.includes("/memories/recall")) {
        recallBankRequested = decodeURIComponent(url.split("/banks/")[1].split("/")[0]);
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            results: [
              {
                id: "mem-oct-2026",
                text: "Rival Cloud Starter plan was $79/mo with CSV export in Oct 2026.",
                type: "world",
                occurred_start: "2026-10-15T00:00:00Z",
                entities: ["Rival Cloud"],
              },
            ],
          })
        );
        return;
      }

      // Mock Hindsight reflect
      if (req.method === "POST" && url.includes("/reflect")) {
        reflectBankRequested = decodeURIComponent(url.split("/banks/")[1].split("/")[0]);
        if (forceReflectError) {
          res.writeHead(500, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ detail: "Reflect timeout" }));
          return;
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            text: "Historical trend: Rival Cloud shifted upmarket and raised Starter pricing from $79/mo to $129/mo.",
          })
        );
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Not found" }));
    });
  });

  await new Promise<void>((resolve) => mockServer.listen(0, "127.0.0.1", resolve));
  const address = mockServer.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  process.env.HINDSIGHT_BASE_URL = baseUrl;
  process.env.HINDSIGHT_API_KEY = "hsk_mock_phase3";
  process.env.NEBIUS_API_KEY = "mock-nebius-key";
  process.env.NEBIUS_BASE_URL = baseUrl;
  process.env.ADVISOR_MODEL = "mock-advisor-model";
  process.env.TOOL_CALL_MODE = "native";

  try {
    const expectedBankId = getCompetitorBankId("user-phase3", "Acme Analytics");

    // 3a. Full recall + reflect + advisor prompt injection
    const recalled = await recallHistoricalContext({
      userId: "user-phase3",
      workspaceKey: "Acme Analytics",
      question: "How has Rival Cloud pricing changed?",
      auditedCompanies: ["Acme Analytics", "Rival Cloud"],
    });

    assert.equal(recallBankRequested, expectedBankId);
    assert.equal(reflectBankRequested, expectedBankId);
    assert.equal(recalled.memories.length, 1);
    assert.ok(recalled.reflectionSummary?.includes("$79/mo to $129/mo"));

    const currentAuditData =
      "[TARGET BUSINESS: Acme Analytics]\nPricing: $99/mo\n[COMPETITOR #1: Rival Cloud]\nPricing: $129/mo";

    const advisorRes = await getAdvisorResponse(
      "How has Rival Cloud pricing changed?",
      currentAuditData,
      ["Acme Analytics", "Rival Cloud"],
      undefined,
      undefined,
      recalled.formattedContext
    );

    assert.ok(
      advisorReceivedUserPrompt.includes("--- VERIFIED COMPETITOR DATA (Extracted Audit Matrix) ---"),
      "Advisor prompt must retain current verified audit data"
    );
    assert.ok(
      advisorReceivedUserPrompt.includes("--- HISTORICAL COMPETITOR MEMORIES (Hindsight) ---"),
      "Advisor prompt must include recalled Hindsight historical context"
    );
    assert.ok(
      advisorReceivedUserPrompt.includes("Rival Cloud Starter plan was $79/mo with CSV export in Oct 2026."),
      "Advisor prompt must contain recalled historical fact"
    );
    assert.ok(advisorRes.answer.includes("$129/mo"));
    console.log("[PASS] Recalled memories & reflect insights injected into advisorModel prompt");

    // 3b. Reflect failure still preserves recalled memories
    forceReflectError = true;
    const partialRecall = await recallHistoricalContext({
      userId: "user-phase3",
      workspaceKey: "Acme Analytics",
      question: "What features did Rival Cloud have?",
      auditedCompanies: ["Rival Cloud"],
    });
    assert.equal(partialRecall.memories.length, 1);
    assert.equal(partialRecall.reflectionSummary, undefined);
    assert.ok(partialRecall.formattedContext.includes("RECALLED HISTORICAL OBSERVATIONS:"));
    console.log("[PASS] Reflect error still preserves recalled memories");

    // 3c. Full Hindsight outage fails open gracefully
    forceHindsightDown = true;
    const downRecall = await recallHistoricalContext({
      userId: "user-phase3",
      workspaceKey: "Acme Analytics",
      question: "Any changes?",
    });
    assert.equal(downRecall.memories.length, 0);
    assert.equal(downRecall.formattedContext, "");
    console.log("[PASS] Hindsight outage degrades gracefully");
  } finally {
    mockServer.close();
  }

  console.log("=== All Phase 3 Hindsight Tests Passed ===");
}

runTests().catch((err) => {
  console.error("Phase 3 test failed:", err);
  process.exit(1);
});
