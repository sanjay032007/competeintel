import assert from "node:assert/strict";
import http from "node:http";
import { getCompetitorBankId } from "../src/lib/hindsight/client";
import {
  detectCompetitorChanges,
  fetchHistoricalSnapshotsForWorkspace,
  formatDetectedChangesContext,
  parseCurrentAuditSnapshots,
  parseRetainedObservationText,
  type CompetitorSnapshot,
} from "../src/lib/hindsight/changes";
import { getAdvisorResponse } from "../src/lib/advisorModel";

async function runTests() {
  console.log("=== Running Phase 4 Historical Change Detection Tests ===");

  const basePrev: CompetitorSnapshot = {
    competitorName: "Rival Cloud",
    domain: "rivalcloud.io",
    observedAt: "2026-10-01T00:00:00.000Z",
    sourceUrls: ["https://rivalcloud.io/pricing"],
    verificationStatus: "verified",
    pricing: "$79/mo Starter, $199/mo Pro",
    keyFeatures: ["Live dashboards", "CSV export", "Slack alerts"],
    positioning: "Affordable analytics for early-stage startups.",
  };

  // 1. Pricing increase + feature addition/removal + positioning shift + source attribution + ordering
  const olderSnap: CompetitorSnapshot = {
    ...basePrev,
    observedAt: "2026-08-01T00:00:00.000Z",
    pricing: "$49/mo Starter",
  };
  const currUp: CompetitorSnapshot = {
    competitorName: "Rival Cloud",
    domain: "rivalcloud.io",
    observedAt: "2026-12-15T00:00:00.000Z",
    sourceUrls: ["https://rivalcloud.io/pricing", "https://rivalcloud.io/features"],
    verificationStatus: "verified",
    pricing: "$129/mo Starter, $299/mo Pro",
    keyFeatures: ["Live dashboards", "CSV export", "SSO & Audit Logs"],
    positioning: "Enterprise analytics for scaling B2B teams.",
  };

  // Pass history out of order to verify chronological sorting (should compare against Oct 2026, not Aug 2026)
  const changesUp = detectCompetitorChanges(currUp, [olderSnap, basePrev]);
  const priceUp = changesUp.find((c) => c.category === "pricing");
  const featAdded = changesUp.find((c) => c.changeType === "feature_added");
  const featRemoved = changesUp.find((c) => c.changeType === "feature_removed");
  const posShift = changesUp.find((c) => c.category === "positioning");

  assert.equal(priceUp?.changeType, "price_increase");
  assert.equal(priceUp?.previousObservedAt, "2026-10-01T00:00:00.000Z");
  assert.equal(priceUp?.currentObservedAt, "2026-12-15T00:00:00.000Z");
  assert.deepEqual(priceUp?.previousSourceUrls, ["https://rivalcloud.io/pricing"]);
  assert.deepEqual(priceUp?.currentSourceUrls, [
    "https://rivalcloud.io/pricing",
    "https://rivalcloud.io/features",
  ]);
  assert.ok(featAdded?.currentValue.includes("SSO & Audit Logs"));
  assert.ok(featRemoved?.previousValue.includes("Slack alerts"));
  assert.equal(posShift?.changeType, "positioning_shift");
  console.log("[PASS] Pricing increase, feature add/remove, positioning shift, ordering & sources");

  // 2. Pricing decrease detection
  const currDown: CompetitorSnapshot = {
    ...basePrev,
    observedAt: "2026-12-15T00:00:00.000Z",
    pricing: "$49/mo Starter, $149/mo Pro",
  };
  const changesDown = detectCompetitorChanges(currDown, [basePrev]);
  assert.equal(changesDown.find((c) => c.category === "pricing")?.changeType, "price_decrease");
  console.log("[PASS] Pricing decrease detection");

  // 3. No-change detection
  const sameCurr: CompetitorSnapshot = {
    ...basePrev,
    observedAt: "2026-12-15T00:00:00.000Z",
  };
  assert.equal(detectCompetitorChanges(sameCurr, [basePrev]).length, 0);
  console.log("[PASS] No-change detection");

  // 4. Partial or unreliable extraction handling (must NEVER fabricate removals/price changes)
  const unreachableCurr: CompetitorSnapshot = {
    competitorName: "Rival Cloud",
    domain: "rivalcloud.io",
    observedAt: "2026-12-15T00:00:00.000Z",
    sourceUrls: [],
    verificationStatus: "unreachable",
    pricing: undefined,
    keyFeatures: [],
    positioning: undefined,
  };
  assert.equal(detectCompetitorChanges(unreachableCurr, [basePrev]).length, 0);

  const partialMissingFeatures: CompetitorSnapshot = {
    competitorName: "Rival Cloud",
    domain: "rivalcloud.io",
    observedAt: "2026-12-15T00:00:00.000Z",
    sourceUrls: ["https://rivalcloud.io"],
    verificationStatus: "partial",
    pricing: undefined, // not publicly listed
    keyFeatures: [], // not extracted -> must NOT treat prior features as removed!
    positioning: "Affordable analytics for early-stage startups.",
  };
  assert.equal(detectCompetitorChanges(partialMissingFeatures, [basePrev]).length, 0);
  console.log("[PASS] Partial / unreachable extractions never fabricated as removals or price changes");

  // 5. Parse retained snapshot & audit context
  const parsedSnap = parseRetainedObservationText(
    [
      "COMPETITOR OBSERVATION SNAPSHOT",
      "Observed Company: Rival Cloud (Competitor)",
      "Domain: rivalcloud.io",
      "Verification Status: VERIFIED",
      "Observation Date: 2026-10-01T00:00:00.000Z",
      "Source URLs: https://rivalcloud.io/pricing",
      "Pricing Plans & Prices: $79/mo Starter",
      "Product Features: Live dashboards; CSV export",
      "Product Positioning: Affordable analytics.",
    ].join("\n")
  );
  assert.equal(parsedSnap?.competitorName, "Rival Cloud");
  assert.deepEqual(parsedSnap?.keyFeatures, ["Live dashboards", "CSV export"]);

  const parsedCurrent = parseCurrentAuditSnapshots(
    "[COMPETITOR #1: Rival Cloud]\nWebsite: rivalcloud.io\nPricing: $129/mo Starter\nKey Features: Live dashboards; SSO\nPositioning: Enterprise analytics."
  );
  assert.equal(parsedCurrent.length, 1);
  assert.equal(parsedCurrent[0].pricing, "$129/mo Starter");
  console.log("[PASS] Retained snapshot and current audit parsers");

  // 6. Cross-user/workspace isolation & Hindsight outage fallback
  assert.notEqual(
    getCompetitorBankId("user-1", "WorkspaceA"),
    getCompetitorBankId("user-2", "WorkspaceA")
  );
  process.env.HINDSIGHT_BASE_URL = "http://127.0.0.1:59999";
  process.env.HINDSIGHT_API_KEY = "hsk_mock";
  const outageSnaps = await fetchHistoricalSnapshotsForWorkspace({
    userId: "user-1",
    workspaceKey: "WorkspaceA",
    timeoutMs: 1500,
  });
  assert.deepEqual(outageSnaps, []);
  console.log("[PASS] Cross-user bank isolation & Hindsight outage fallback");

  // 7. Historical changes influence advisorModel prompt
  let capturedPrompt = "";
  const mockLlmServer = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const parsed = JSON.parse(Buffer.concat(chunks).toString("utf-8"));
      capturedPrompt = parsed.messages?.find((m: any) => m.role === "user")?.content || "";
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(
        JSON.stringify({
          id: "mock-p4",
          model: parsed.model,
          choices: [
            {
              index: 0,
              message: {
                role: "assistant",
                content: "Rival Cloud increased Starter pricing from $79/mo to $129/mo and added SSO.",
              },
            },
          ],
        })
      );
    });
  });

  await new Promise<void>((resolve) => mockLlmServer.listen(0, "127.0.0.1", resolve));
  const addr = mockLlmServer.address() as { port: number };
  process.env.NEBIUS_BASE_URL = `http://127.0.0.1:${addr.port}`;
  process.env.NEBIUS_API_KEY = "mock-key";
  process.env.ADVISOR_MODEL = "mock-model";

  try {
    const formattedChanges = formatDetectedChangesContext(changesUp);
    assert.ok(formattedChanges.includes("DETECTED COMPETITOR CHANGES"));
    assert.ok(formattedChanges.includes("when CompeteIntel recorded each snapshot"));

    const res = await getAdvisorResponse(
      "What changed with Rival Cloud and how should we respond?",
      "[COMPETITOR #1: Rival Cloud]\nPricing: $129/mo Starter",
      ["Rival Cloud"],
      undefined,
      undefined,
      "",
      formattedChanges
    );
    assert.ok(capturedPrompt.includes("DETECTED COMPETITOR CHANGES"));
    assert.ok(capturedPrompt.includes("SSO & Audit Logs"));
    assert.ok(res.answer.includes("$129/mo"));
    console.log("[PASS] Detected changes correctly influence advisor prompt & response");
  } finally {
    mockLlmServer.close();
  }

  console.log("=== All Phase 4 Hindsight Tests Passed ===");
}

runTests().catch((err) => {
  console.error("Phase 4 test failed:", err);
  process.exit(1);
});
