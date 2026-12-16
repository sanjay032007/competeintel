import assert from "node:assert/strict";
import http from "node:http";
import { getCompetitorBankId, resolveAuthorizedWorkspaceKey } from "../src/lib/hindsight/client";
import { listWorkspaceMemories } from "../src/lib/hindsight/explorer";
import { recallFeedbackContext, retainAdvisorFeedback } from "../src/lib/hindsight/feedback";
import { getAdvisorResponse } from "../src/lib/advisorModel";

async function runTests() {
  console.log("=== Running Phase 5 Feedback & Memory Explorer Tests ===");

  // 1. Unauthenticated access & cross-user isolation
  assert.equal(
    await resolveAuthorizedWorkspaceKey({ userId: "", requestedWorkspaceKey: "Acme" }),
    null
  );
  assert.equal(
    await resolveAuthorizedWorkspaceKey({ userId: "guest", requestedWorkspaceKey: "Acme" }),
    null
  );
  assert.notEqual(
    getCompetitorBankId("user-1", "Acme"),
    getCompetitorBankId("user-2", "Acme")
  );
  console.log("[PASS] Unauthenticated rejection & cross-user bank isolation");

  // 2. Mock Hindsight + Mock LLM server
  const storedDocs = new Map<string, { text: string; created_at: string }>();
  let retainCalls = 0;
  let forceOutage = false;
  let capturedAdvisorPrompt = "";

  // Seed initial observation and change documents
  storedDocs.set("ci_obs_rival_1", {
    created_at: "2026-12-10T10:00:00.000Z",
    text: [
      "COMPETITOR OBSERVATION SNAPSHOT",
      "Observed Company: Rival Cloud (Competitor)",
      "Domain: rivalcloud.io",
      "Verification Status: VERIFIED",
      "Observation Date: 2026-12-10T10:00:00.000Z",
      "Source URLs: https://rivalcloud.io/pricing",
      "Pricing Plans & Prices: $129/mo Pro",
      "Product Features: Live dashboards; SSO",
      "Product Positioning: Enterprise analytics.",
    ].join("\n"),
  });
  storedDocs.set("ci_chg_rival_1", {
    created_at: "2026-12-12T10:00:00.000Z",
    text: [
      "DETECTED COMPETITOR CHANGE",
      "Competitor: Rival Cloud",
      "Category: pricing (price_increase)",
      "Previous Observed Value: $79/mo Pro",
      "Current Observed Value: $129/mo Pro",
      "Previous Observation Recorded: 2026-10-01T00:00:00.000Z",
      "Current Observation Recorded: 2026-12-10T10:00:00.000Z",
      "Previous Sources: https://rivalcloud.io/pricing",
      "Current Sources: https://rivalcloud.io/pricing",
      "Confidence: HIGH | Verification Status: VERIFIED",
    ].join("\n"),
  });

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const bodyStr = Buffer.concat(chunks).toString("utf-8");
      const url = req.url || "";

      if (url.endsWith("/chat/completions")) {
        const parsed = JSON.parse(bodyStr);
        capturedAdvisorPrompt = parsed.messages?.find((m: any) => m.role === "user")?.content || "";
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id: "mock-p5-chat",
            model: parsed.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content: "Respecting your feedback against discounting, focus on annual value bundles.",
                },
              },
            ],
          })
        );
        return;
      }

      if (forceOutage) {
        res.writeHead(503, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "Hindsight unavailable" }));
        return;
      }

      if (req.method === "PUT" && url.includes("/banks/") && !url.includes("/memories") && !url.includes("/documents")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ bank_id: "mock" }));
        return;
      }

      if (req.method === "GET" && url.includes("/documents/")) {
        const docId = decodeURIComponent(url.split("/documents/")[1].split("?")[0]);
        const found = storedDocs.get(docId);
        if (found) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              id: docId,
              bank_id: "mock",
              original_text: found.text,
              content_hash: "h",
              created_at: found.created_at,
              updated_at: found.created_at,
              memory_unit_count: 1,
            })
          );
        } else {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ detail: "Not found" }));
        }
        return;
      }

      if (req.method === "GET" && url.includes("/documents")) {
        const items = Array.from(storedDocs.entries()).map(([id, v]) => ({
          id,
          created_at: v.created_at,
          updated_at: v.created_at,
        }));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            items,
            total: items.length,
            limit: 50,
            offset: 0,
          })
        );
        return;
      }

      if (req.method === "POST" && url.includes("/memories/recall")) {
        const feedbackTexts = Array.from(storedDocs.entries())
          .filter(([id]) => id.startsWith("ci_fb_"))
          .map(([id, v]) => ({
            id,
            text: v.text,
            type: "world",
            occurred_start: v.created_at,
          }));
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ results: feedbackTexts }));
        return;
      }

      if (req.method === "POST" && url.includes("/memories")) {
        retainCalls++;
        const parsed = JSON.parse(bodyStr);
        const item = parsed?.items?.[0];
        if (item?.document_id && item?.content) {
          storedDocs.set(item.document_id, {
            text: item.content,
            created_at: item.timestamp || new Date().toISOString(),
          });
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: true, bank_id: "mock", items_count: 1, async: false }));
        return;
      }

      if (req.method === "POST" && url.includes("/reflect")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ text: "• Rival Cloud moved upmarket from $79/mo to $129/mo." }));
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Not found" }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const addr = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  process.env.HINDSIGHT_BASE_URL = baseUrl;
  process.env.HINDSIGHT_API_KEY = "hsk_mock_p5";
  process.env.NEBIUS_BASE_URL = baseUrl;
  process.env.NEBIUS_API_KEY = "mock-nebius-key";
  process.env.ADVISOR_MODEL = "mock-advisor";

  try {
    // 3. Feedback retention & duplicate skipping
    const fb1 = await retainAdvisorFeedback({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      recommendationId: "rec_1",
      rating: "not_helpful",
      explanation: "We do not want to offer discounts; focus on annual value.",
      recommendationExcerpt: "Lower your Starter price to $49/mo.",
      competitorName: "Rival Cloud",
    });
    assert.equal(fb1.retained, true);
    assert.equal(retainCalls, 1);

    const fbDup = await retainAdvisorFeedback({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      recommendationId: "rec_1",
      rating: "not_helpful",
      explanation: "We do not want to offer discounts; focus on annual value.",
      competitorName: "Rival Cloud",
    });
    assert.equal(fbDup.retained, false);
    assert.equal(fbDup.skippedDuplicate, true);
    assert.equal(retainCalls, 1);
    console.log("[PASS] Feedback retention & duplicate skipping");

    // 4. Memory Explorer retrieval, filtering, pagination & source attribution
    const allRes = await listWorkspaceMemories({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      includeInsights: true,
      limit: 2,
      offset: 0,
    });
    assert.equal(allRes.available, true);
    assert.equal(allRes.total, 3);
    assert.equal(allRes.items.length, 2);
    assert.equal(allRes.hasMore, true);
    assert.ok(allRes.insights?.includes("Rival Cloud"));

    const page2 = await listWorkspaceMemories({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      limit: 2,
      offset: 2,
    });
    assert.equal(page2.items.length, 1);
    assert.equal(page2.hasMore, false);

    const obsOnly = await listWorkspaceMemories({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      type: "observation",
      competitor: "Rival Cloud",
      dateFrom: "2026-12-01T00:00:00.000Z",
    });
    assert.equal(obsOnly.total, 1);
    assert.deepEqual(obsOnly.items[0].sourceUrls, ["https://rivalcloud.io/pricing"]);
    assert.equal(obsOnly.items[0].verificationStatus, "verified");
    console.log("[PASS] Memory Explorer retrieval, filtering, pagination & source attribution");

    // 5. Feedback recall & future advisor adaptation
    const recalledFb = await recallFeedbackContext({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      question: "How should we price against Rival Cloud?",
      competitors: ["Rival Cloud"],
    });
    assert.ok(recalledFb.feedbackItems.length >= 1);
    assert.ok(recalledFb.formattedContext.includes("USER FEEDBACK & PREFERENCES"));

    const advisorRes = await getAdvisorResponse(
      "How should we price against Rival Cloud?",
      "[COMPETITOR #1: Rival Cloud]\nPricing: $129/mo Pro",
      ["Rival Cloud"],
      undefined,
      undefined,
      "",
      "",
      recalledFb.formattedContext
    );
    assert.ok(capturedAdvisorPrompt.includes("We do not want to offer discounts"));
    assert.ok(advisorRes.answer.includes("annual value"));
    console.log("[PASS] Feedback recalled and passed into future advisor prompt");

    // 6. Hindsight outage fallback
    forceOutage = true;
    const downExplorer = await listWorkspaceMemories({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
    });
    assert.equal(downExplorer.available, true); // empty/safe fallback when listDocuments fails
    assert.equal(downExplorer.items.length, 0);

    const downFb = await retainAdvisorFeedback({
      userId: "user-p5",
      workspaceKey: "Acme Analytics",
      recommendationId: "rec_2",
      rating: "helpful",
    });
    assert.equal(downFb.retained, false);
    console.log("[PASS] Hindsight outage degrades gracefully");
  } finally {
    server.close();
  }

  console.log("=== All Phase 5 Hindsight Tests Passed ===");
}

runTests().catch((err) => {
  console.error("Phase 5 test failed:", err);
  process.exit(1);
});
