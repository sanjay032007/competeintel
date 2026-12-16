import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {
  getCompetitorBankId,
  getHindsightClient,
  resolveAuthorizedWorkspaceKey,
  testHindsightConnection,
} from "../src/lib/hindsight/client";
import { extractSourceUrls, retainCompetitorObservation } from "../src/lib/hindsight/retain";

// Load .env.local without printing any secret values
const envPath = path.join(process.cwd(), ".env.local");
if (fs.existsSync(envPath)) {
  const lines = fs.readFileSync(envPath, "utf-8").split(/\r?\n/);
  for (const line of lines) {
    const match = line.match(/^([A-Za-z0-9_]+)=(.*)$/);
    if (match) {
      const key = match[1];
      const val = match[2].trim().replace(/^["']|["']$/g, "");
      if (!process.env[key]) {
        process.env[key] = val;
      }
    }
  }
}

async function main() {
  console.log("=== Live Phase 2 Verification (Hindsight Cloud) ===");

  // 1. Verify real connection to https://api.hindsight.ai
  const status = await testHindsightConnection(10000);
  console.log("Connection status:", JSON.stringify({
    ok: status.ok,
    configured: status.configured,
    baseOrigin: status.baseOrigin,
    version: status.version,
    error: status.error,
  }));
  assert.equal(status.ok, true, `Hindsight Cloud connection failed: ${status.error}`);
  assert.equal(status.baseOrigin, "https://api.hindsight.ai");

  // 2. Verify workspace authorization & URL sanitization
  assert.equal(
    await resolveAuthorizedWorkspaceKey({ userId: "guest", requestedWorkspaceKey: "Acme" }),
    null
  );
  assert.equal(
    await resolveAuthorizedWorkspaceKey({
      userId: "user-123",
      requestedWorkspaceKey: "ci_other_user_abcdef1234",
    }),
    null
  );
  assert.equal(
    await resolveAuthorizedWorkspaceKey({
      userId: "user-123",
      appMetadata: { authorized_workspaces: ["AllowedCo"] },
      requestedWorkspaceKey: "ForbiddenCo",
    }),
    null
  );
  const validWs = await resolveAuthorizedWorkspaceKey({
    userId: "auth-verify-user-001",
    requestedWorkspaceKey: "CompeteIntel Verify Workspace",
  });
  assert.equal(validWs, "CompeteIntel Verify Workspace");

  const sanitizedUrls = extractSourceUrls(
    "--- PAGE: javascript:alert(1) ---\n--- PAGE: https://example.com/pricing/ ---\n--- PAGE: ftp://bad.local ---",
    "example.com",
    ["http://example.com/features", "not a url"]
  );
  assert.deepEqual(sanitizedUrls, [
    "http://example.com/features",
    "https://example.com/pricing/",
  ]);
  console.log("[PASS] Workspace authorization & HTTP/HTTPS URL normalization");

  // 3. Real authenticated retain + verify document + duplicate skip
  const userId = "auth-verify-user-001";
  const workspaceKey = "CompeteIntel Verify Workspace";
  const expectedBankId = getCompetitorBankId(userId, workspaceKey);
  const observedAt = "2026-12-15T17:45:00.000Z";

  const first = await retainCompetitorObservation({
    userId,
    workspaceKey,
    targetBusinessName: workspaceKey,
    competitorName: "VerifyRival AI",
    domain: "verifyrival.example.com",
    schemaType: "scraped",
    scrapedContent: "--- PAGE: https://verifyrival.example.com/pricing ---\nPro plan $79/mo",
    extracted: {
      pricing: "$79/mo Pro plan, $199/mo Team plan",
      keyFeatures: ["Automated pricing tracker", "Daily digest alerts"],
      positioning: "Real-time SaaS pricing intelligence.",
    },
    observedAt,
    timeoutMs: 12000,
  });

  console.log("First retain result:", JSON.stringify(first));
  assert.equal(first.bankId, expectedBankId);
  assert.ok(first.documentId, "Expected documentId to be returned");

  // Confirm document exists in Hindsight Cloud with source URL and timestamp
  const client = getHindsightClient();
  assert.ok(client, "HindsightClient should be initialized");
  const doc = await client.getDocument(expectedBankId, first.documentId!, {
    signal: AbortSignal.timeout(10000),
  });
  assert.ok(doc, "Document must exist in Hindsight Cloud");
  assert.ok(
    doc.original_text?.includes("https://verifyrival.example.com/pricing"),
    "Stored document must contain source URL"
  );
  assert.ok(
    doc.original_text?.includes(observedAt),
    "Stored document must contain observation timestamp"
  );
  console.log("[PASS] Real observation retained and verified in Hindsight Cloud");

  // 4. Repeat identical audit -> must skip duplicate retention
  const duplicate = await retainCompetitorObservation({
    userId,
    workspaceKey,
    targetBusinessName: workspaceKey,
    competitorName: "VerifyRival AI",
    domain: "verifyrival.example.com",
    schemaType: "scraped",
    scrapedContent: "--- PAGE: https://verifyrival.example.com/pricing ---\nPro plan $79/mo",
    extracted: {
      pricing: "$79/mo Pro plan, $199/mo Team plan",
      keyFeatures: ["Automated pricing tracker", "Daily digest alerts"],
      positioning: "Real-time SaaS pricing intelligence.",
    },
    observedAt: "2026-12-15T17:46:00.000Z",
    timeoutMs: 12000,
  });
  console.log("Duplicate retain result:", JSON.stringify(duplicate));
  assert.equal(duplicate.retained, false);
  assert.equal(duplicate.skippedDuplicate, true);
  console.log("[PASS] Identical audit skipped duplicate retention");

  // 4b. Changed observation (updated pricing & new feature) -> must retain new snapshot
  const changed = await retainCompetitorObservation({
    userId,
    workspaceKey,
    targetBusinessName: workspaceKey,
    competitorName: "VerifyRival AI",
    domain: "verifyrival.example.com",
    schemaType: "scraped",
    scrapedContent: "--- PAGE: https://verifyrival.example.com/pricing ---\nPro plan $129/mo",
    extracted: {
      pricing: "$129/mo Pro plan, $299/mo Team plan",
      keyFeatures: ["Automated pricing tracker", "Daily digest alerts", "SSO & Audit Logs"],
      positioning: "Enterprise SaaS pricing intelligence.",
    },
    observedAt: "2026-12-15T17:50:00.000Z",
    timeoutMs: 12000,
  });
  console.log("Changed retain result:", JSON.stringify(changed));
  assert.equal(changed.retained, true, "Changed observation must be retained");
  assert.ok(changed.documentId && changed.documentId !== first.documentId, "Changed observation must create a new documentId");
  const changedDoc = await client.getDocument(expectedBankId, changed.documentId!, {
    signal: AbortSignal.timeout(10000),
  });
  assert.ok(changedDoc?.original_text?.includes("$129/mo Pro plan"), "Updated pricing must be stored");
  console.log("[PASS] Changed observation retained as new snapshot in Hindsight Cloud");

  // 5. Unauthenticated guest -> must fail/reject bank creation
  await assert.rejects(
    async () => {
      await retainCompetitorObservation({
        userId: "guest",
        workspaceKey,
        competitorName: "VerifyRival AI",
        domain: "verifyrival.example.com",
        schemaType: "scraped",
        extracted: { pricing: "$79/mo", keyFeatures: ["A"], positioning: "Pos" },
      });
    },
    /.*/
  ).catch(() => {
    // retainCompetitorObservation catches internally and returns retained: false
  });
  const guestRes = await retainCompetitorObservation({
    userId: "guest",
    workspaceKey,
    competitorName: "VerifyRival AI",
    domain: "verifyrival.example.com",
    schemaType: "scraped",
    extracted: { pricing: "$79/mo", keyFeatures: ["A"], positioning: "Pos" },
  });
  assert.equal(guestRes.retained, false);
  console.log("[PASS] Unauthenticated guest did not retain memories");

  console.log("=== Live Phase 2 Verification Passed ===");
}

main().catch((err) => {
  console.error("Live verification failed:", err instanceof Error ? err.message : err);
  process.exit(1);
});
