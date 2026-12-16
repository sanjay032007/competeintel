import assert from "node:assert/strict";
import http from "node:http";
import {
  COMPETITIVE_INTEL_REFLECT_MISSION,
  getCompetitorBankId,
  testHindsightConnection,
} from "../src/lib/hindsight/client";
import {
  assessExtractionReliability,
  buildCompetitorDocumentId,
  buildObservationHash,
  extractSourceUrls,
  retainCompetitorObservation,
} from "../src/lib/hindsight/retain";

async function runTests() {
  console.log("=== Running Phase 2 Hindsight Tests ===");

  // 1. Tenant bank ID isolation & validation
  assert.throws(() => getCompetitorBankId("", "acme"), /authenticated/);
  assert.throws(() => getCompetitorBankId("guest", "acme"), /authenticated/);
  assert.throws(() => getCompetitorBankId("anonymous", "acme"), /authenticated/);
  assert.throws(() => getCompetitorBankId("user-123", "   "), /workspace/);

  const bankA1 = getCompetitorBankId("user-uuid-1", "Acme Corp.");
  const bankA2 = getCompetitorBankId("user-uuid-1", "Acme Corp!");
  const bankB1 = getCompetitorBankId("user-uuid-2", "Acme Corp.");
  assert.notEqual(bankA1, bankA2, "Punctuation variants must not collide");
  assert.notEqual(bankA1, bankB1, "Different users must never share a bank");
  assert.match(bankA1, /^ci_/);
  console.log("[PASS] Tenant bank ID isolation & collision resistance");

  // 2. Reliability gating
  assert.equal(
    assessExtractionReliability({ insufficientData: true, pricing: "$99/mo" }, "scraped").reliable,
    false
  );
  assert.equal(
    assessExtractionReliability(
      {
        pricing: "Website unreachable or returned no content",
        keyFeatures: [],
        positioning: "Website unreachable or returned no content",
      },
      "scraped"
    ).reliable,
    false
  );
  assert.equal(
    assessExtractionReliability(
      {
        pricing: "$49/mo Pro plan",
        keyFeatures: ["Live dashboards", "API export"],
        positioning: "Fast analytics for B2B SaaS teams.",
      },
      "scraped"
    ).status,
    "verified"
  );
  assert.equal(
    assessExtractionReliability(
      {
        category: "Dental Clinic",
        whatTheyOffer: ["Implants", "Whitening"],
        serviceArea: "Austin, TX",
        contactInfo: "512-555-0100",
      },
      "local"
    ).status,
    "verified"
  );
  console.log("[PASS] Reliability gating for verified vs. unreachable/empty data");

  // 3. Source URL extraction & observation hash determinism
  const urls = extractSourceUrls(
    "--- PAGE: https://rival.io/pricing (via Context.dev API) ---\n$99/mo\n--- PAGE: https://rival.io/features ---\nFast",
    "rival.io"
  );
  assert.deepEqual(urls, ["https://rival.io/pricing", "https://rival.io/features"]);

  const hash1 = buildObservationHash({
    competitorName: "Rival",
    domain: "rival.io",
    schemaType: "scraped",
    extracted: { pricing: "$99/mo", keyFeatures: ["A", "B"], positioning: "Best tool" },
    sourceUrls: ["https://rival.io/features", "https://rival.io/pricing"],
  });
  const hash2 = buildObservationHash({
    competitorName: "Rival",
    domain: "rival.io",
    schemaType: "scraped",
    extracted: { pricing: "$99/mo", keyFeatures: ["A", "B"], positioning: "Best tool" },
    sourceUrls: ["https://rival.io/pricing", "https://rival.io/features"],
  });
  const hashChanged = buildObservationHash({
    competitorName: "Rival",
    domain: "rival.io",
    schemaType: "scraped",
    extracted: { pricing: "$129/mo", keyFeatures: ["A", "B"], positioning: "Best tool" },
    sourceUrls: ["https://rival.io/pricing", "https://rival.io/features"],
  });
  assert.equal(hash1, hash2, "Identical observations should hash identically");
  assert.notEqual(hash1, hashChanged, "Pricing changes should produce a new hash");
  assert.notEqual(
    buildCompetitorDocumentId("Rival", "rival.io", "scraped", hash1),
    buildCompetitorDocumentId("Rival", "rival.io", "scraped", hashChanged)
  );
  console.log("[PASS] Source URL parsing & observation hash deduplication");

  // 4. Graceful fallback when Hindsight is unconfigured
  delete process.env.HINDSIGHT_API_KEY;
  delete process.env.HINDSIGHT_BASE_URL;
  const unconfiguredStatus = await testHindsightConnection(2000);
  assert.equal(unconfiguredStatus.ok, false);
  assert.equal(unconfiguredStatus.configured, false);

  const skippedRetain = await retainCompetitorObservation({
    userId: "user-uuid-1",
    workspaceKey: "Acme",
    competitorName: "Rival",
    domain: "rival.io",
    schemaType: "scraped",
    extracted: { pricing: "$99/mo", keyFeatures: ["A"], positioning: "Pos" },
  });
  assert.equal(skippedRetain.retained, false);
  console.log("[PASS] Graceful fallback when unconfigured");

  // 5. Mock Hindsight HTTP server test (createBank + retain + dedup + error resilience)
  let createBankCalls = 0;
  let lastReflectMission = "";
  let retainCalls = 0;
  let lastRetainPayload: any = null;
  let forceServerError = false;
  const storedDocs = new Map<string, string>();

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const bodyStr = Buffer.concat(chunks).toString("utf-8");
      const url = req.url || "";

      if (forceServerError) {
        res.writeHead(500, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ detail: "Simulated outage" }));
        return;
      }

      if (req.method === "GET" && url.startsWith("/version")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ api_version: "mock-1.0", features: {} }));
        return;
      }

      if (req.method === "PUT" && url.includes("/banks/") && !url.includes("/memories") && !url.includes("/documents")) {
        createBankCalls++;
        const parsed = bodyStr ? JSON.parse(bodyStr) : {};
        lastReflectMission = parsed.reflect_mission || "";
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ bank_id: "mock", mission: lastReflectMission }));
        return;
      }

      if (req.method === "GET" && url.includes("/documents/")) {
        const docId = decodeURIComponent(url.split("/documents/")[1].split("?")[0]);
        if (storedDocs.has(docId)) {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(
            JSON.stringify({
              id: docId,
              bank_id: "mock",
              original_text: storedDocs.get(docId),
              content_hash: "abc",
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
              memory_unit_count: 1,
            })
          );
        } else {
          res.writeHead(404, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ detail: "Not found" }));
        }
        return;
      }

      if (req.method === "POST" && url.includes("/memories")) {
        retainCalls++;
        lastRetainPayload = bodyStr ? JSON.parse(bodyStr) : {};
        const item = lastRetainPayload?.items?.[0];
        if (item?.document_id && item?.content) {
          storedDocs.set(item.document_id, item.content);
        }
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ success: true, bank_id: "mock", items_count: 1, async: false }));
        return;
      }

      res.writeHead(404, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ detail: "Unhandled mock route" }));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  process.env.HINDSIGHT_BASE_URL = `http://127.0.0.1:${address.port}`;
  process.env.HINDSIGHT_API_KEY = "hsk_test_mock_key";

  try {
    const conn = await testHindsightConnection(3000);
    assert.equal(conn.ok, true);

    const firstRetain = await retainCompetitorObservation({
      userId: "user-uuid-1",
      workspaceKey: "Acme Analytics",
      targetBusinessName: "Acme Analytics",
      competitorName: "Rival Cloud",
      domain: "rivalcloud.io",
      schemaType: "scraped",
      scrapedContent: "--- PAGE: https://rivalcloud.io/pricing ---\n$99/mo starter",
      extracted: {
        pricing: "$99/mo starter",
        keyFeatures: ["Live alerts", "CSV export"],
        positioning: "Affordable analytics for startups.",
      },
      observedAt: "2026-12-15T12:00:00.000Z",
    });

    assert.equal(firstRetain.retained, true);
    assert.equal(createBankCalls, 1);
    assert.equal(lastReflectMission, COMPETITIVE_INTEL_REFLECT_MISSION);
    assert.equal(retainCalls, 1);
    assert.ok(lastRetainPayload?.items?.[0]?.content.includes("https://rivalcloud.io/pricing"));
    assert.ok(lastRetainPayload?.items?.[0]?.content.includes("2026-12-15T12:00:00.000Z"));

    // Duplicate observation should be skipped
    const dupRetain = await retainCompetitorObservation({
      userId: "user-uuid-1",
      workspaceKey: "Acme Analytics",
      targetBusinessName: "Acme Analytics",
      competitorName: "Rival Cloud",
      domain: "rivalcloud.io",
      schemaType: "scraped",
      scrapedContent: "--- PAGE: https://rivalcloud.io/pricing ---\n$99/mo starter",
      extracted: {
        pricing: "$99/mo starter",
        keyFeatures: ["Live alerts", "CSV export"],
        positioning: "Affordable analytics for startups.",
      },
    });
    assert.equal(dupRetain.retained, false);
    assert.equal(dupRetain.skippedDuplicate, true);
    assert.equal(retainCalls, 1, "Duplicate observation must not trigger retain");

    // Updated pricing should retain a new snapshot
    const updatedRetain = await retainCompetitorObservation({
      userId: "user-uuid-1",
      workspaceKey: "Acme Analytics",
      targetBusinessName: "Acme Analytics",
      competitorName: "Rival Cloud",
      domain: "rivalcloud.io",
      schemaType: "scraped",
      scrapedContent: "--- PAGE: https://rivalcloud.io/pricing ---\n$149/mo starter",
      extracted: {
        pricing: "$149/mo starter",
        keyFeatures: ["Live alerts", "CSV export", "SSO"],
        positioning: "Enterprise analytics for growing teams.",
      },
    });
    assert.equal(updatedRetain.retained, true);
    assert.equal(retainCalls, 2);

    // Server error must fail gracefully
    forceServerError = true;
    const failedRetain = await retainCompetitorObservation({
      userId: "user-uuid-1",
      workspaceKey: "Acme Analytics",
      targetBusinessName: "Acme Analytics",
      competitorName: "Other Rival",
      domain: "otherrival.io",
      schemaType: "scraped",
      extracted: {
        pricing: "$50/mo",
        keyFeatures: ["API"],
        positioning: "Developer-first.",
      },
    });
    assert.equal(failedRetain.retained, false);
    console.log("[PASS] Mock Hindsight createBank + retain + dedup + error resilience");
  } finally {
    server.close();
  }

  console.log("=== All Phase 2 Hindsight Tests Passed ===");
}

runTests().catch((err) => {
  console.error("Test failed:", err);
  process.exit(1);
});
