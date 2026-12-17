import assert from "node:assert/strict";
import http from "node:http";
import {
  extractAuditProvenance,
  formatAuditProvenanceInventory,
} from "../src/lib/hindsight/provenance";
import { recallHistoricalContext } from "../src/lib/hindsight/recall";
import { getAdvisorResponse } from "../src/lib/advisorModel";

const PUMA_AUDIT_MATRIX = [
  "[TARGET BUSINESS: PUMA]",
  "- Domain: puma.com",
  "- Source URLs: https://us.puma.com/us/en/men/shoes/running",
  "- Audit Status: VERIFIED / FULLY POPULATED DATA",
  "- Product Summary: Global athletic footwear, apparel, and accessories.",
  "- Pricing: Running shoes $90-$180, lifestyle sneakers $75-$120",
  "- Key Features: NITRO foam cushioning; PUMAGRIP outsole; ForeverRun series",
  "- Positioning: Performance-meets-sportstyle athletic brand.",
  "",
  "[COMPETITOR #1: Nike]",
  "- Domain: nike.com",
  "- Source URLs: https://www.nike.com/running",
  "- Audit Status: VERIFIED / FULLY POPULATED DATA",
  "- Product Summary: Global athletic footwear and sportswear leader.",
  "- Pricing: Running shoes $110-$285",
  "- Key Features: ZoomX foam; Air Zoom units; Nike Run Club ecosystem",
  "- Positioning: Premium innovation and elite athletic performance.",
  "",
  "[COMPETITOR #2: Adidas]",
  "- Domain: adidas.com",
  "- Source URLs: https://www.adidas.com/us/running",
  "- Audit Status: THIN DATA / LIMITED AUDIT DATA",
  "- Product Summary: Sportswear and running footwear.",
  "- Pricing: Not publicly listed on website",
  "- Key Features: Lightstrike Pro; Adizero racing line",
  "- Positioning: Not publicly listed",
  "",
  "[COMPETITOR #3: New Balance]",
  "- Domain: newbalance.com",
  "- Audit Status: INSUFFICIENT DATA / WEBSITE UNREACHABLE (Timeout)",
].join("\n");

async function runTests() {
  console.log("=== Running PUMA Provenance & Memory Attribution Tests ===");

  // Issue 1 & Issue 4: Exact audit provenance & missing fields inventory
  const provenance = extractAuditProvenance(PUMA_AUDIT_MATRIX);
  assert.equal(provenance.length, 4);

  const pumaProv = provenance.find((p) => p.name === "PUMA")!;
  assert.equal(pumaProv.status, "verified");
  assert.deepEqual(pumaProv.sourceUrls, ["https://us.puma.com/us/en/men/shoes/running"]);
  assert.equal(pumaProv.missingFields.length, 1); // Team Signal not in block

  const adidasProv = provenance.find((p) => p.name === "Adidas")!;
  assert.equal(adidasProv.status, "thin");
  assert.ok(adidasProv.missingFields.includes("Pricing"));
  assert.ok(adidasProv.missingFields.includes("Positioning"));
  assert.ok(adidasProv.populatedFields.includes("Key Features"));

  const nbProv = provenance.find((p) => p.name === "New Balance")!;
  assert.equal(nbProv.status, "unreachable");
  assert.ok(nbProv.sourceCoverage.includes("Unreachable"));

  const formattedInv = formatAuditProvenanceInventory(PUMA_AUDIT_MATRIX);
  assert.ok(formattedInv.includes("AUDIT PROVENANCE & MISSING FIELDS INVENTORY"));
  assert.ok(formattedInv.includes("https://www.nike.com/running"));
  console.log("[PASS] Issue 1 & 4: PUMA audit provenance & missing fields inventory verified");

  // Issue 2 & Issue 5: Actual Hindsight memory retrieval, enrichment & empty notice
  let returnEmptyRecall = false;
  let capturedPrompt = "";

  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => {
      const bodyStr = Buffer.concat(chunks).toString("utf-8");
      const url = req.url || "";

      if (url.endsWith("/chat/completions")) {
        const parsed = JSON.parse(bodyStr);
        capturedPrompt = parsed.messages?.find((m: any) => m.role === "user")?.content || "";
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            id: "mock-puma",
            model: parsed.model,
            choices: [
              {
                index: 0,
                message: {
                  role: "assistant",
                  content:
                    "Verified Audit Facts: PUMA ($90-$180) vs Nike ($110-$285). Historical Hindsight Memory [mem-nike-1 / doc:ci_obs_nike_oct]: Nike ZoomX started at $100 in Oct 2026.",
                },
              },
            ],
          })
        );
        return;
      }

      if (req.method === "POST" && url.includes("/memories/recall")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            results: returnEmptyRecall
              ? []
              : [
                  {
                    id: "mem-nike-1",
                    text: "Nike running shoes priced $100-$250 with ZoomX foam.",
                    type: "world",
                    occurred_start: "2026-10-12T08:00:00.000Z",
                    entities: ["Nike"],
                  },
                ],
          })
        );
        return;
      }

      if (req.method === "POST" && url.includes("/reflect")) {
        res.writeHead(200, { "Content-Type": "application/json" });
        res.end(
          JSON.stringify({
            text: "Stored Hindsight observation shows Nike raised entry running prices from $100 to $110.",
          })
        );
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
  process.env.HINDSIGHT_API_KEY = "hsk_mock_puma";
  process.env.NEBIUS_BASE_URL = baseUrl;
  process.env.NEBIUS_API_KEY = "mock-nebius";
  process.env.ADVISOR_MODEL = "mock-advisor";

  try {
    // Issue 2 & 5: With stored snapshot enrichment
    const recalled = await recallHistoricalContext({
      userId: "puma-user-1",
      workspaceKey: "PUMA",
      question: "What do you remember about Nike and which memories influenced your advice?",
      auditedCompanies: ["PUMA", "Nike", "Adidas", "New Balance"],
      knownSnapshots: [
        {
          competitorName: "Nike",
          domain: "nike.com",
          observedAt: "2026-10-12T08:00:00.000Z",
          sourceUrls: ["https://www.nike.com/running"],
          verificationStatus: "verified",
          pricing: "$100-$250",
          keyFeatures: ["ZoomX foam"],
          documentId: "ci_obs_nike_oct",
        },
      ],
    });

    assert.equal(recalled.memories.length, 1);
    assert.equal(recalled.memories[0].documentId, "ci_obs_nike_oct");
    assert.equal(recalled.memories[0].competitorName, "Nike");
    assert.deepEqual(recalled.memories[0].sourceUrls, ["https://www.nike.com/running"]);
    assert.ok(recalled.memories[0].relevance);
    assert.ok(recalled.formattedContext.includes("doc:ci_obs_nike_oct"));
    assert.ok(recalled.formattedContext.includes("Observation Recorded: 2026-10-12T08:00:00.000Z"));
    console.log("[PASS] Issue 2 & 5: Hindsight memories enriched with docId, URLs, timestamps & relevance");

    // Issue 3: Evidence-backed recommendations + provenance injected into advisor prompt
    await getAdvisorResponse(
      "Are your recommendations based on verified data, and which memories influenced them?",
      PUMA_AUDIT_MATRIX,
      ["PUMA", "Nike", "Adidas", "New Balance"],
      undefined,
      undefined,
      recalled.formattedContext
    );

    assert.ok(capturedPrompt.includes("AUDIT PROVENANCE & MISSING FIELDS INVENTORY"));
    assert.ok(capturedPrompt.includes("https://us.puma.com/us/en/men/shoes/running"));
    assert.ok(capturedPrompt.includes("doc:ci_obs_nike_oct"));
    console.log("[PASS] Issue 3: Audit provenance and memory IDs injected into advisor prompt");

    // Issue 2 (empty Hindsight case): Explicitly informs model no memories exist
    returnEmptyRecall = true;
    const emptyRecall = await recallHistoricalContext({
      userId: "puma-user-1",
      workspaceKey: "PUMA-New",
      question: "What do you remember about PUMA?",
      auditedCompanies: ["PUMA"],
    });
    assert.equal(emptyRecall.memories.length, 0);
    assert.ok(emptyRecall.formattedContext.includes("NO STORED HINDSIGHT MEMORIES FOUND"));
    console.log("[PASS] Issue 2 (empty): Explicit no-memory notice prevents fabricated timelines");
  } finally {
    server.close();
  }

  console.log("=== All PUMA Provenance & Attribution Tests Passed ===");
}

runTests().catch((err) => {
  console.error("PUMA provenance test failed:", err);
  process.exit(1);
});
