import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  detectCompetitorChanges,
  fetchHistoricalSnapshotsForWorkspace,
  formatDetectedChangesContext,
  parseCurrentAuditSnapshots,
} from "../src/lib/hindsight/changes";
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

// Explicitly verify NO Nebius credentials are required
delete process.env.NEBIUS_API_KEY;
delete process.env.ADVISOR_MODEL;
delete process.env.VERIFIER_MODEL;

async function main() {
  console.log("=== Live Phase 4 End-to-End Advisor Test (Gemini/Groq + Hindsight Cloud, No Nebius) ===");

  const userId = "auth-verify-user-001";
  const workspaceKey = "CompeteIntel Verify Workspace";

  const currentAuditText = [
    "[TARGET BUSINESS: CompeteIntel Verify Workspace]",
    "Website: competeintel.local",
    "Pricing: $99/mo Pro",
    "Key Features: Real-time competitor matrix; Strategy advisor",
    "Positioning: Grounded competitive intelligence for SaaS.",
    "",
    "[COMPETITOR #1: VerifyRival AI]",
    "Website: verifyrival.example.com",
    "Pricing: $179/mo Pro plan, $399/mo Enterprise plan",
    "Key Features: Automated pricing tracker; Daily digest alerts; SSO & Audit Logs; AI Battlecards",
    "Positioning: Enterprise revenue intelligence platform.",
  ].join("\n");

  const [recalled, historicalSnapshots] = await Promise.all([
    recallHistoricalContext({
      userId,
      workspaceKey,
      question: "How did VerifyRival AI pricing and features change, and how should we respond?",
      auditedCompanies: ["VerifyRival AI"],
      timeoutMs: 15000,
    }),
    fetchHistoricalSnapshotsForWorkspace({
      userId,
      workspaceKey,
      timeoutMs: 15000,
    }),
  ]);

  assert.ok(historicalSnapshots.length > 0, "Expected historical snapshots from Hindsight Cloud");
  const currentSnaps = parseCurrentAuditSnapshots(currentAuditText);
  const detectedChanges = currentSnaps.flatMap((s) =>
    detectCompetitorChanges(s, historicalSnapshots)
  );
  assert.ok(detectedChanges.length > 0, "Expected detected pricing/feature/positioning changes");

  const changesContext = formatDetectedChangesContext(detectedChanges);
  console.log("Detected changes count:", detectedChanges.length);
  console.log("Change categories:", detectedChanges.map((c) => `${c.category}:${c.changeType}`).join(", "));

  const advisorResponse = await getAdvisorResponse(
    "What changed for VerifyRival AI compared to our past audits, and what strategic move should CompeteIntel Verify Workspace make?",
    currentAuditText,
    ["CompeteIntel Verify Workspace", "VerifyRival AI"],
    undefined,
    undefined,
    recalled.formattedContext,
    changesContext
  );

  assert.ok(advisorResponse.answer.length > 50, "Expected substantive strategy response from Gemini/Groq");
  console.log("[PASS] Live Gemini/Groq advisor generated strategy response (length:", advisorResponse.answer.length, "chars)");
  console.log("Advisor response preview:", advisorResponse.answer.slice(0, 320).replace(/\s+/g, " ") + "...");
  console.log("=== Live Phase 4 End-to-End Test Passed ===");
}

main().catch((err) => {
  console.error("Live Phase 4 test failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
