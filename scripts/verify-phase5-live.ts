import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { listWorkspaceMemories } from "../src/lib/hindsight/explorer";
import { recallFeedbackContext, retainAdvisorFeedback } from "../src/lib/hindsight/feedback";
import { recallHistoricalContext } from "../src/lib/hindsight/recall";
import { getAdvisorResponse } from "../src/lib/advisorModel";

const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, "utf-8").split(/\r?\n/)) {
    const m = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (m && !process.env[m[1]]) {
      process.env[m[1]] = m[2].trim().replace(/^["']|["']$/g, "");
    }
  }
}

delete process.env.NEBIUS_API_KEY;
delete process.env.ADVISOR_MODEL;
delete process.env.VERIFIER_MODEL;

async function main() {
  console.log("=== Live Phase 5 End-to-End Validation (Hindsight Cloud + Gemini) ===");

  const userId = "auth-verify-user-001";
  const workspaceKey = "CompeteIntel Verify Workspace";
  const runSuffix = Date.now().toString(36);

  // 1. Retain NOT_HELPFUL feedback
  const notHelpful = await retainAdvisorFeedback({
    userId,
    workspaceKey,
    recommendationId: `live_rec_nh_${runSuffix}`,
    rating: "not_helpful",
    explanation: "Do not recommend discounting or a free tier; our margin policy forbids discounting.",
    recommendationExcerpt: "Launch a $29/mo discounted tier to undercut VerifyRival AI.",
    question: "How should we price against VerifyRival AI?",
    competitorName: "VerifyRival AI",
    timeoutMs: 12000,
  });
  console.log("Not helpful retain:", JSON.stringify(notHelpful));
  assert.equal(notHelpful.retained, true, "Not-helpful feedback must be retained in Hindsight Cloud");

  // 2. Retain HELPFUL feedback
  const helpful = await retainAdvisorFeedback({
    userId,
    workspaceKey,
    recommendationId: `live_rec_h_${runSuffix}`,
    rating: "helpful",
    explanation: "Emphasizing annual enterprise SLAs and white-glove onboarding worked well for us.",
    recommendationExcerpt: "Bundle annual enterprise SLAs and white-glove onboarding at $99/mo+.",
    question: "How should we position against VerifyRival AI?",
    competitorName: "VerifyRival AI",
    timeoutMs: 12000,
  });
  console.log("Helpful retain:", JSON.stringify(helpful));
  assert.equal(helpful.retained, true, "Helpful feedback must be retained in Hindsight Cloud");

  // 3. Duplicate feedback must be skipped
  const duplicate = await retainAdvisorFeedback({
    userId,
    workspaceKey,
    recommendationId: `live_rec_nh_${runSuffix}`,
    rating: "not_helpful",
    explanation: "Do not recommend discounting or a free tier; our margin policy forbids discounting.",
    competitorName: "VerifyRival AI",
    timeoutMs: 12000,
  });
  console.log("Duplicate feedback:", JSON.stringify(duplicate));
  assert.equal(duplicate.retained, false);
  assert.equal(duplicate.skippedDuplicate, true);
  console.log("[PASS] Helpful, Not helpful, and duplicate feedback handling verified on Hindsight Cloud");

  // 4. Confirm feedback appears in Memory Explorer (with filtering & pagination)
  const explorerFeedback = await listWorkspaceMemories({
    userId,
    workspaceKey,
    type: "feedback",
    limit: 10,
    offset: 0,
    includeInsights: true,
    timeoutMs: 15000,
  });
  assert.equal(explorerFeedback.available, true);
  assert.ok(
    explorerFeedback.items.some((i) => i.id === notHelpful.documentId && i.rating === "not_helpful"),
    "Not-helpful feedback must appear in Memory Explorer"
  );
  assert.ok(
    explorerFeedback.items.some((i) => i.id === helpful.documentId && i.rating === "helpful"),
    "Helpful feedback must appear in Memory Explorer"
  );
  console.log("[PASS] Both feedback entries verified in Memory Explorer (total feedback:", explorerFeedback.total, ")");

  // 5. Cross-user isolation check on Hindsight Cloud
  const otherUserExplorer = await listWorkspaceMemories({
    userId: "unauthorized-user-xyz",
    workspaceKey,
    type: "all",
    timeoutMs: 10000,
  });
  assert.equal(otherUserExplorer.items.length, 0, "Different user must see 0 memories");
  console.log("[PASS] Cross-user Memory Explorer isolation verified on Hindsight Cloud");

  // 6. Recall feedback + historical context and generate live Gemini strategy response
  const [recalledHistory, recalledFeedback] = await Promise.all([
    recallHistoricalContext({
      userId,
      workspaceKey,
      question: "What pricing and positioning strategy should we use against VerifyRival AI?",
      auditedCompanies: ["VerifyRival AI"],
      timeoutMs: 12000,
    }),
    recallFeedbackContext({
      userId,
      workspaceKey,
      question: "What pricing and positioning strategy should we use against VerifyRival AI?",
      competitors: ["VerifyRival AI"],
      timeoutMs: 12000,
    }),
  ]);
  console.log("Recalled feedback items:", recalledFeedback.feedbackItems.length);
  assert.ok(recalledFeedback.feedbackItems.length >= 1, "Expected recalled feedback from Hindsight Cloud");

  const advisorRes = await getAdvisorResponse(
    "What pricing and positioning strategy should we use against VerifyRival AI given our past preferences?",
    "[TARGET BUSINESS: CompeteIntel Verify Workspace]\nPricing: $99/mo\n[COMPETITOR #1: VerifyRival AI]\nPricing: $179/mo Pro",
    ["CompeteIntel Verify Workspace", "VerifyRival AI"],
    undefined,
    undefined,
    recalledHistory.formattedContext,
    "",
    recalledFeedback.formattedContext
  );
  assert.ok(advisorRes.answer.length > 50);
  console.log("[PASS] Live Gemini advisor generated feedback-aware response (length:", advisorRes.answer.length, ")");
  console.log("Response preview:", advisorRes.answer.slice(0, 300).replace(/\s+/g, " ") + "...");

  // 7. Graceful outage fallback
  const prevUrl = process.env.HINDSIGHT_BASE_URL;
  process.env.HINDSIGHT_BASE_URL = "http://127.0.0.1:59999";
  const outageRes = await listWorkspaceMemories({
    userId,
    workspaceKey,
    timeoutMs: 1500,
  });
  process.env.HINDSIGHT_BASE_URL = prevUrl;
  assert.equal(outageRes.items.length, 0);
  console.log("[PASS] Graceful Hindsight outage fallback verified");

  console.log("=== Live Phase 5 End-to-End Validation Passed ===");
}

main().catch((err) => {
  console.error("Live Phase 5 validation failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
