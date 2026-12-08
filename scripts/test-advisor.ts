import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { getAdvisorResponse, verifyResponse, parseAuditedCompanies, checkQuestionCompanyMatch } from "../src/lib/advisorModel";
import { stripReasoning, createNebiusChatCompletion } from "../src/lib/nebius";
import { getModelsForRole, getToolCallMode } from "../src/lib/nebiusConfig";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Set up synthetic test environment variables
process.env.NEBIUS_API_KEY = "mock-nebius-token-factory-key";
process.env.NEBIUS_BASE_URL = "https://mock.tokenfactory.nebius.com/v1";
process.env.ADVISOR_MODEL = "nvidia/nemotron-4-340b-instruct,nvidia/llama-3.1-nemotron-70b-instruct";
process.env.VERIFIER_MODEL = "nvidia/llama-3.1-nemotron-70b-instruct";
process.env.TOOL_CALL_MODE = "native";
process.env.TAVILY_API_KEY = "mock-tavily-key";
delete process.env.GROQ_API_KEY;
delete process.env.GEMINI_API_KEY;

// Load test fixtures
const fixturePath = path.join(__dirname, "../tests/fixtures/competitor-data-formatted.txt");
const competitorDataFixture = fs.readFileSync(fixturePath, "utf-8");

const jsonFixturePath = path.join(__dirname, "../tests/fixtures/audit-report-sample.json");
const auditReportFixture = JSON.parse(fs.readFileSync(jsonFixturePath, "utf-8"));
const auditedCompanies = auditReportFixture.competitors.map((c: any) => c.name);

// Setup mock fetch router
interface MockHandler {
  match: (url: string, init?: RequestInit) => boolean;
  handle: (url: string, init?: RequestInit) => Promise<Response>;
}

let mockHandlers: MockHandler[] = [];

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const urlStr = typeof input === "string" ? input : input.toString();

  // Handle Tavily search mock
  if (urlStr.includes("api.tavily.com")) {
    return new Response(
      JSON.stringify({
        results: [
          {
            title: "CareFlow Clinical Operations Benchmark 2026",
            url: "https://careflow-news.com/benchmarks",
            content: "CareFlow enterprise suite demonstrated 22% reduction in nurse scheduling conflicts.",
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  // Handle Nebius mock handlers
  for (const handler of mockHandlers) {
    if (handler.match(urlStr, init)) {
      return handler.handle(urlStr, init);
    }
  }

  // Fallback to original fetch or 404 for unhandled mock
  return new Response(JSON.stringify({ error: "Unhandled mock endpoint" }), { status: 404 });
};

// Test runner helper
let passedCount = 0;
let failedCount = 0;

async function runTest(name: string, fn: () => Promise<void>) {
  try {
    process.stdout.write(`• Running: ${name}... `);
    await fn();
    console.log("✅ PASSED");
    passedCount++;
  } catch (err: any) {
    console.log(`❌ FAILED\n  Error: ${err?.message || err}`);
    if (err?.stack) {
      console.log(`  Stack: ${err.stack.split("\n").slice(1, 4).join("\n")}`);
    }
    failedCount++;
  }
}

function assert(condition: boolean, message: string) {
  if (!condition) {
    throw new Error(message);
  }
}

async function main() {
  console.log("\n========================================================");
  console.log(" CompeteIntel: Nebius Token Factory Advisor & Verifier Tests");
  console.log("========================================================\n");

  // TEST 1: Reasoning Stripping Unit Tests
  await runTest("Reasoning stripping (<think> blocks, unclosed <think>, and reasoning_content)", async () => {
    // 1. Closed <think> block
    const withThink = "<think>\nInvestigating competitor pricing model...\n</think>\nCareFlow charges $45/nurse/month.";
    assert(stripReasoning(withThink) === "CareFlow charges $45/nurse/month.", "Failed to strip closed think block");

    // 2. Unclosed <think> block (streaming cut-off or model abort)
    const unclosedThink = "<think>\nModel started thinking and never closed tag";
    assert(stripReasoning(unclosedThink) === "", "Failed to strip unclosed think block");

    // 3. Multi-line think block followed by recommendation
    const multiLine = "Leading recommendation:\n<think>Internal notes here\nLine 2</think>Execute B2B pilots.";
    assert(stripReasoning(multiLine) === "Leading recommendation:\nExecute B2B pilots.", "Failed multi-line think block");
  });

  // TEST 2: Role Configuration & Missing Role Errors
  await runTest("Role configuration validation & missing role rejection", async () => {
    const advisorModels = getModelsForRole("advisor");
    assert(advisorModels.length === 2, "Expected 2 advisor models in fallback list");
    assert(advisorModels[0] === "nvidia/nemotron-4-340b-instruct", "Expected nemotron-4-340b as primary");

    // Test missing role
    const oldVerifier = process.env.VERIFIER_MODEL;
    try {
      delete process.env.VERIFIER_MODEL;
      let caught = false;
      try {
        getModelsForRole("verifier");
      } catch (err: any) {
        caught = true;
        assert(err.message.includes("VERIFIER_MODEL"), "Expected error mentioning VERIFIER_MODEL");
      }
      assert(caught, "Should throw error when role is missing");
    } finally {
      process.env.VERIFIER_MODEL = oldVerifier;
    }
  });

  // TEST 3: Audit-Only Question (Zero tool calls required)
  await runTest("Audit-only question with direct answer (Zero tool calls)", async () => {
    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async (_url, init) => {
          const body = JSON.parse(init?.body as string);
          assert(body.model === "nvidia/nemotron-4-340b-instruct", "Called unexpected model");
          return new Response(
            JSON.stringify({
              id: "chat-001",
              model: body.model,
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: "According to the verified audit matrix, CareFlow Enterprise charges $45/nurse/month billed annually.",
                    reasoning_content: "Checking verified audit data only. No search required.",
                  },
                },
              ],
              usage: { prompt_tokens: 420, completion_tokens: 38, total_tokens: 458 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      },
    ];

    const res = await getAdvisorResponse(
      "What is CareFlow Enterprise's verified pricing model?",
      competitorDataFixture,
      auditedCompanies
    );

    assert(res.answer.includes("$45/nurse/month"), "Response did not contain expected pricing");
    assert(!res.answer.includes("reasoning_content"), "Response leaked reasoning");
    assert(res.sources.length === 0, "Audit-only question should not have external sources");
  });

  // TEST 4: Native Tool Calling Loop (search_web via Tavily)
  await runTest("Native tool-calling loop (search_web triggered, executed, and synthesized)", async () => {
    let callCount = 0;
    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async (_url, init) => {
          callCount++;
          const body = JSON.parse(init?.body as string);

          if (callCount === 1) {
            // First turn: model requests search_web tool
            return new Response(
              JSON.stringify({
                id: "chat-tool-1",
                model: body.model,
                choices: [
                  {
                    message: {
                      role: "assistant",
                      content: null,
                      tool_calls: [
                        {
                          id: "call_tavily_1",
                          type: "function",
                          function: {
                            name: "search_web",
                            arguments: JSON.stringify({ query: "CareFlow nursing scheduling benchmark 2026" }),
                          },
                        },
                      ],
                    },
                  },
                ],
                usage: { prompt_tokens: 500, completion_tokens: 25, total_tokens: 525 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          } else {
            // Second turn: model receives tool output and returns final answer
            assert(body.messages.some((m: any) => m.role === "tool"), "Tool output was not fed back to model");
            return new Response(
              JSON.stringify({
                id: "chat-tool-2",
                model: body.model,
                choices: [
                  {
                    message: {
                      role: "assistant",
                      content: "Recent 2026 industry benchmarks show CareFlow achieved a 22% reduction in scheduling conflicts.",
                    },
                  },
                ],
                usage: { prompt_tokens: 650, completion_tokens: 30, total_tokens: 680 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
        },
      },
    ];

    const res = await getAdvisorResponse(
      "How do CareFlow's latest scheduling metrics look in 2026?",
      competitorDataFixture,
      auditedCompanies
    );

    assert(callCount === 2, `Expected 2 turns in agent loop, got ${callCount}`);
    assert(res.answer.includes("22% reduction"), "Final answer missing search synthesis");
    assert(res.sources.length > 0, "Expected sources from Tavily search");
    assert(res.sources[0].title.includes("CareFlow"), "Source title mismatch");
  });

  // TEST 5: JSON-Action Mode (TOOL_CALL_MODE=json)
  await runTest("JSON-Action tool-calling mode (TOOL_CALL_MODE=json with Zod validation)", async () => {
    process.env.TOOL_CALL_MODE = "json";
    let jsonTurn = 0;

    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async (_url, init) => {
          jsonTurn++;
          if (jsonTurn === 1) {
            // Model outputs JSON tool action
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      role: "assistant",
                      content: JSON.stringify({
                        action: "call_tool",
                        tool_name: "search_web",
                        parameters: { query: "ApexHealth clinical outcomes" },
                      }),
                    },
                  },
                ],
                usage: { prompt_tokens: 400, completion_tokens: 40, total_tokens: 440 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          } else {
            // Model outputs final_answer action
            return new Response(
              JSON.stringify({
                choices: [
                  {
                    message: {
                      role: "assistant",
                      content: JSON.stringify({
                        action: "final_answer",
                        answer: "ApexHealth provides predictive acute care intelligence with validated clinical metrics.",
                      }),
                    },
                  },
                ],
                usage: { prompt_tokens: 580, completion_tokens: 35, total_tokens: 615 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }
        },
      },
    ];

    try {
      const res = await getAdvisorResponse(
        "Evaluate ApexHealth clinical outcomes compared to general market",
        competitorDataFixture,
        auditedCompanies
      );

      assert(jsonTurn === 2, `Expected 2 JSON turns, got ${jsonTurn}`);
      assert(res.answer.includes("ApexHealth provides predictive acute care intelligence"), "JSON answer mismatch");
    } finally {
      process.env.TOOL_CALL_MODE = "native";
    }
  });

  // TEST 6: Thin-Data Competitor Guardrail
  await runTest("Thin-data competitor guardrail detection and status mapping", async () => {
    const companyList = parseAuditedCompanies(competitorDataFixture);
    const healthBridge = companyList.find((c) => c.name.toLowerCase().includes("healthbridge"));
    assert(healthBridge !== undefined, "HealthBridge should be in company list");
    assert(healthBridge?.status === "thin", `HealthBridge should have status 'thin', got: ${healthBridge?.status}`);

    const matchCheck = checkQuestionCompanyMatch("What are the dish items and pricing for HealthBridge?", companyList);
    assert(matchCheck.matchedCompanies.some((c) => c.status === "thin"), "Should detect question matched thin-data entity");
  });

  // TEST 7: Unreachable Target Guardrail
  await runTest("Unreachable target competitor guardrail detection", async () => {
    const companyList = parseAuditedCompanies(competitorDataFixture);
    const mediCrawl = companyList.find((c) => c.name.toLowerCase().includes("medicrawl"));
    assert(mediCrawl !== undefined, "MediCrawl should be in company list");
    assert(mediCrawl?.status === "unreachable", `MediCrawl should have status 'unreachable', got: ${mediCrawl?.status}`);

    const matchCheck = checkQuestionCompanyMatch("What is MediCrawl Telehealth's enterprise fee?", companyList);
    assert(matchCheck.matchedCompanies.some((c) => c.status === "unreachable"), "Should detect question matched unreachable entity");
  });

  // TEST 8: Company Not in Audit Guardrail
  await runTest("Company not in audit guardrail detection", async () => {
    const companyList = parseAuditedCompanies(competitorDataFixture);
    const matchCheck = checkQuestionCompanyMatch("How does ApexHealth compare against Suki AI and One Medical?", companyList);
    assert(matchCheck.unAuditedMentions.length >= 1, "Should flag unaudited entities");
    assert(
      matchCheck.unAuditedMentions.includes("Suki AI") || matchCheck.unAuditedMentions.some((m) => m.includes("Suki")),
      "Should identify Suki AI as not in audit"
    );
  });

  // TEST 9: Verifier Failure and Retry Flow
  await runTest("Verifier failure detection and single-retry correction flow", async () => {
    // 1. Initial draft claiming unverified prices for thin-data competitor
    const draftAnswerWithViolation = "HealthBridge Analytics charges $10,000 per consultation according to internal sources.";

    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async () => {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      passed: false,
                      issues: ["Stated specific unverified pricing of $10,000 for thin-data company HealthBridge Analytics without labeling."],
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      },
    ];

    const verification = await verifyResponse(draftAnswerWithViolation, competitorDataFixture, auditedCompanies);
    assert(!verification.passed, "Verifier should reject unverified pricing statement");
    assert(verification.issues.length === 1, "Expected 1 verification issue");
    assert(verification.issues[0].includes("HealthBridge"), "Issue should mention HealthBridge");

    // 2. Revised draft that properly discloses limited audit data
    const revisedAnswer = "While direct audit data for HealthBridge Analytics is limited as pricing was not publicly listed on their site, general market estimates suggest consulting engagements vary widely.";

    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async () => {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: JSON.stringify({
                      passed: true,
                      issues: [],
                    }),
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      },
    ];

    const revisedVerification = await verifyResponse(revisedAnswer, competitorDataFixture, auditedCompanies);
    assert(revisedVerification.passed, "Revised draft should pass verification");
    assert(revisedVerification.issues.length === 0, "Revised draft should have 0 issues");
  });

  // TEST 10: Verifier Fail-Open Behavior (Invalid JSON or Network Error)
  await runTest("Verifier fail-open behavior on invalid JSON response", async () => {
    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async () => {
          return new Response(
            JSON.stringify({
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: "This is NOT valid JSON output from the verifier model.",
                  },
                },
              ],
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      },
    ];

    const verification = await verifyResponse("Some draft answer", competitorDataFixture, auditedCompanies);
    assert(verification.passed, "Verifier must fail-open (passed=true) when model returns invalid JSON");
    assert(verification.issues.length === 0, "Issues should be empty on fail-open");
  });

  // TEST 11: Model Fallback on HTTP 429 and Error Handling
  await runTest("Model fallback cascade (Primary 429 -> Fallback model succeeds)", async () => {
    let attemptedPrimary = false;
    let attemptedBackup = false;

    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async (_url, init) => {
          const body = JSON.parse(init?.body as string);

          if (body.model === "nvidia/nemotron-4-340b-instruct") {
            attemptedPrimary = true;
            return new Response(
              JSON.stringify({
                error: { message: "Rate limit exceeded. Token quota reached.", code: 429 },
              }),
              { status: 429, headers: { "Content-Type": "application/json" } }
            );
          }

          if (body.model === "nvidia/llama-3.1-nemotron-70b-instruct") {
            attemptedBackup = true;
            return new Response(
              JSON.stringify({
                model: body.model,
                choices: [
                  {
                    message: {
                      role: "assistant",
                      content: "Response successfully delivered by fallback model llama-3.1-nemotron-70b.",
                    },
                  },
                ],
                usage: { prompt_tokens: 300, completion_tokens: 25, total_tokens: 325 },
              }),
              { status: 200, headers: { "Content-Type": "application/json" } }
            );
          }

          return new Response(JSON.stringify({ error: "Unknown model" }), { status: 400 });
        },
      },
    ];

    const res = await getAdvisorResponse(
      "Test fallback behavior",
      competitorDataFixture,
      auditedCompanies
    );

    assert(attemptedPrimary, "Expected primary model to be attempted");
    assert(attemptedBackup, "Expected backup model to be invoked after primary 429");
    assert(res.answer.includes("llama-3.1-nemotron-70b"), "Answer should be generated by fallback model");
  });

  // TEST 12: End-to-End Client Token Logging & Clean Stripping
  await runTest("createNebiusChatCompletion client wrapper direct validation", async () => {
    mockHandlers = [
      {
        match: (url) => url.includes("/chat/completions"),
        handle: async (_url, init) => {
          const body = JSON.parse(init?.body as string);
          return new Response(
            JSON.stringify({
              model: body.model,
              choices: [
                {
                  message: {
                    role: "assistant",
                    content: "<think>Hidden deliberation</think>Direct clean response.",
                    reasoning_content: "Dropped reasoning tokens",
                  },
                },
              ],
              usage: { prompt_tokens: 120, completion_tokens: 15, total_tokens: 135 },
            }),
            { status: 200, headers: { "Content-Type": "application/json" } }
          );
        },
      },
    ];

    const clientRes = await createNebiusChatCompletion({
      model: "nvidia/nemotron-4-340b-instruct",
      role: "advisor",
      messages: [{ role: "user", content: "Direct ping" }],
    });

    assert(clientRes.content === "Direct clean response.", `Content not cleanly stripped, got: '${clientRes.content}'`);
    assert(clientRes.usage?.total_tokens === 135, "Usage token count mismatch");
  });

  console.log("\n========================================================");
  console.log(` Test Execution Summary: ${passedCount} Passed, ${failedCount} Failed`);
  console.log("========================================================\n");

  if (failedCount > 0) {
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Test execution crashed:", err);
  process.exit(1);
});
