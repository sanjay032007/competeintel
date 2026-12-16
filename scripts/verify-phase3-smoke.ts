import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { getCompetitorBankId } from "../src/lib/hindsight/client";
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

async function main() {
  console.log("=== Live Phase 3 Smoke Test (Hindsight Cloud) ===");

  const userId = "auth-verify-user-001";
  const workspaceKey = "CompeteIntel Verify Workspace";
  const expectedBankId = getCompetitorBankId(userId, workspaceKey);

  // 1. Recall observations retained during Phase 2 + run reflect() on Hindsight Cloud
  const recalled = await recallHistoricalContext({
    userId,
    workspaceKey,
    question: "How did VerifyRival AI pricing and features change?",
    auditedCompanies: ["VerifyRival AI"],
    includeReflection: true,
    timeoutMs: 15000,
  });

  console.log("Recalled bankId:", recalled.bankId);
  console.log("Recalled count:", recalled.memories.length);
  console.log("Reflect summary present:", Boolean(recalled.reflectionSummary));

  assert.equal(recalled.bankId, expectedBankId);
  assert.ok(recalled.memories.length > 0, "Expected at least 1 recalled memory from Phase 2");
  assert.ok(
    recalled.formattedContext.includes("HISTORICAL COMPETITOR MEMORIES (Hindsight)"),
    "Formatted historical context must be populated"
  );
  console.log("[PASS] Recalled Phase 2 observations & ran reflect() on Hindsight Cloud");

  // 2. Confirm cross-user isolation on Hindsight Cloud (different user gets 0 memories for same workspace name)
  const isolated = await recallHistoricalContext({
    userId: "other-unauthorized-user-999",
    workspaceKey,
    question: "How did VerifyRival AI pricing change?",
    auditedCompanies: ["VerifyRival AI"],
    includeReflection: false,
    timeoutMs: 10000,
  });
  assert.equal(
    isolated.memories.length,
    0,
    "Different user must never recall memories from another user's bank"
  );
  console.log("[PASS] Cross-user recall isolation verified on Hindsight Cloud");

  // 3. Confirm advisor receives historical context (using Gemini fallback if Nebius is not configured)
  const currentAuditData = `[TARGET BUSINESS: CompeteIntel Verify Workspace]\nPricing: $99/mo\n[COMPETITOR #1: VerifyRival AI]\nPricing: $129/mo Pro plan, $299/mo Team plan`;
  if (process.env.ADVISOR_MODEL && process.env.NEBIUS_API_KEY) {
    const advisorRes = await getAdvisorResponse(
      "Compare VerifyRival AI's current pricing with its historical pricing.",
      currentAuditData,
      ["CompeteIntel Verify Workspace", "VerifyRival AI"],
      undefined,
      undefined,
      recalled.formattedContext
    );
    assert.ok(advisorRes.answer.length > 20);
    console.log("[PASS] Advisor generated response with historical context");
  } else {
    console.log("[INFO] ADVISOR_MODEL/NEBIUS_API_KEY not configured; verified formattedContext payload ready for advisorModel:", recalled.formattedContext.length, "chars");
  }

  // 4. Confirm graceful fallback when Hindsight is unreachable
  const prevUrl = process.env.HINDSIGHT_BASE_URL;
  process.env.HINDSIGHT_BASE_URL = "http://127.0.0.1:59999";
  const fallbackRes = await recallHistoricalContext({
    userId,
    workspaceKey,
    question: "Any changes?",
    timeoutMs: 2000,
  });
  process.env.HINDSIGHT_BASE_URL = prevUrl;
  assert.equal(fallbackRes.memories.length, 0);
  assert.equal(fallbackRes.formattedContext, "");
  console.log("[PASS] Hindsight outage falls back gracefully");

  console.log("=== Live Phase 3 Smoke Test Passed ===");
}

main().catch((err) => {
  console.error("Phase 3 smoke test failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
