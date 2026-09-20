import { GoogleGenAI } from "@google/genai";

/**
 * Ordered chain of currently active Gemini models to attempt sequentially.
 * If quota/rate limit (429, ResourceExhausted, 403) or 404 is hit, it automatically shifts to the next model.
 */
export const GEMINI_MODEL_CHAIN = [
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-3.7-flash",
  "gemini-3.6-flash",
  "gemini-3.5-flash",
  "gemini-3.5-flash-lite",
  "gemini-2.5-pro",
  "gemini-flash-latest"
];

// Hard ceiling per generateContent attempt. Gemini can accept a connection and
// never respond (observed on tools-retry attempts), so every call must carry an
// abort signal instead of being allowed to pend forever.
const DEFAULT_ATTEMPT_TIMEOUT_MS = 25000;

export interface FallbackTimeoutOptions {
  /** Max duration of a single model attempt (default 25s). */
  attemptTimeoutMs?: number
  /** Max duration of the whole chain incl. retries; throws once exceeded. */
  totalTimeoutMs?: number
}

function isTimeoutError(error: any): boolean {
  const name = (error?.name || "").toLowerCase();
  const message = (error?.message || "").toLowerCase();
  return (
    name === "aborterror" ||
    message.includes("aborted") ||
    message.includes("timed out") ||
    message.includes("timeout")
  );
}

/**
 * Checks if an error is related to quota limits, rate limiting, or model unavailability.
 */
export function isQuotaOrLimitError(error: any): boolean {
  if (!error) return false;

  const status = error.status || error.code || error.statusCode;
  const message = (error.message || JSON.stringify(error)).toLowerCase();

  if (status === 429 || status === 403 || status === 404 || status === 503) {
    return true;
  }

  const quotaKeywords = [
    "resource_exhausted",
    "resourceexhausted",
    "quota",
    "rate limit",
    "ratelimit",
    "too many requests",
    "limit reached",
    "exceeded your current quota",
    "free_tier_expired",
    "overloaded",
    "not found",
    "no longer available"
  ];

  return quotaKeywords.some(keyword => message.includes(keyword));
}

/**
 * Fallback to Groq if all Gemini models fail or exhaust quota.
 */
async function fallbackToGroq(contents: any, isJsonExpected = true) {
  const groqApiKey = process.env.GROQ_API_KEY;
  if (!groqApiKey) return null;

  const groqModels = [
    "gpt-6-astra",
    "openai/gpt-oss-120b",
    "qwen/qwen3.8-27b",
    "openai/gpt-oss-20b",
    "groq/compound-mini",
  ];
  const promptText = typeof contents === "string" ? contents : JSON.stringify(contents);

  for (const model of groqModels) {
    try {
      let baseURL = "https://api.groq.com/openai/v1/chat/completions";
      let currentApiKey = groqApiKey;
      if (model === "gpt-6-astra") {
        baseURL = "https://api.experientiallabs.ai/v1/chat/completions";
        currentApiKey = process.env.EXPLABS_API_KEY || "";
      }

      console.log(`[Groq Fallback] Attempting generation with model: ${model}`);
      const res = await fetch(baseURL, {
        method: "POST",
        headers: {
          "Authorization": `Bearer ${currentApiKey}`,
          "Content-Type": "application/json"
        },
        // Groq can also hang; never let a single failover call pend forever.
        signal: AbortSignal.timeout(20000),
        body: JSON.stringify({
          model,
          temperature: 0.2,
          messages: [
            {
              role: "system",
              content: isJsonExpected
                ? "You are an intelligent data extraction and analysis engine. You must output strictly valid, well-formed JSON matching the requested requirements."
                : "You are an intelligent data analysis engine."
            },
            {
              role: "user",
              content: promptText
            }
          ],
          ...(isJsonExpected ? { response_format: { type: "json_object" } } : {})
        })
      });

      if (res.ok) {
        const data = await res.json();
        const text = data.choices?.[0]?.message?.content;
        if (text) {
          console.log(`[Groq Fallback] Successfully generated response with model: ${model}`);
          return { text };
        }
      }
    } catch (groqErr: any) {
      console.warn(`[Groq Fallback] Model ${model} failed:`, groqErr?.message || groqErr);
    }
  }

  return null;
}

/**
 * Generates content using GoogleGenAI SDK with automatic model shifting on quota limit and Groq failover.
 * Every attempt is bounded by an abort-signal timeout so a hanging Gemini request
 * fails explicitly instead of leaving the caller (e.g. the audit wizard) stuck.
 */
export async function generateContentWithModelFallback(
  ai: GoogleGenAI,
  params: {
    contents: any;
    config?: any;
  },
  options?: FallbackTimeoutOptions
) {
  const attemptTimeoutMs = options?.attemptTimeoutMs ?? DEFAULT_ATTEMPT_TIMEOUT_MS;
  const deadline = options?.totalTimeoutMs ? Date.now() + options.totalTimeoutMs : null;
  let lastError: any = null;

  const generateWithTimeout = async (model: string, config: any) => {
    const remainingMs = deadline !== null ? deadline - Date.now() : attemptTimeoutMs;
    if (remainingMs <= 500) {
      throw new Error(`Timeout deadline reached (${options?.totalTimeoutMs}ms total) before calling "${model}".`);
    }
    const effectiveTimeoutMs = Math.min(attemptTimeoutMs, remainingMs);
    const abortController = new AbortController();
    const timer = setTimeout(() => abortController.abort(), effectiveTimeoutMs);
    try {
      return await ai.models.generateContent({
        model,
        contents: params.contents,
        config: {
          ...(config ?? {}),
          abortSignal: abortController.signal
        }
      });
    } finally {
      clearTimeout(timer);
    }
  };

  for (let i = 0; i < GEMINI_MODEL_CHAIN.length; i++) {
    const currentModel = GEMINI_MODEL_CHAIN[i];

    if (deadline !== null && Date.now() >= deadline) {
      const timeoutError = new Error(`Gemini fallback chain exceeded total timeout of ${options?.totalTimeoutMs}ms.`);
      console.warn(`[Gemini Shift] Total timeout reached before model "${currentModel}". Aborting chain.`);
      lastError = lastError ? new Error(`${lastError?.message || lastError}; ${timeoutError.message}`) : timeoutError;
      break;
    }

    // Attempt 1: With original config (including tools like googleSearch)
    try {
      console.log(`[Gemini Fallback] Attempting generation with model: ${currentModel}`);
      const response = await generateWithTimeout(currentModel, params.config);
      console.log(`[Gemini Fallback] Success using model: ${currentModel}`);
      return response;
    } catch (err: any) {
      lastError = err;
      const reason = isTimeoutError(err)
        ? `timed out after limit (request aborted)`
        : `failed (status=${err.status ?? err.code ?? "unknown"}): ${err.message || err}`;
      console.warn(`[Gemini Shift] Primary attempt ${reason} on model "${currentModel}"`);

      // Attempt 2: If config contained tools (e.g. googleSearch) and failed, retry this model WITHOUT tools
      if (params.config && params.config.tools) {
        if (deadline !== null && Date.now() >= deadline) {
          console.warn(`[Gemini Shift] Total timeout reached before tools-retry on "${currentModel}". Aborting.`);
          break;
        }
        try {
          console.log(`[Gemini Fallback] Retrying model "${currentModel}" without external tools...`);
          const cleanConfig = { ...params.config };
          delete cleanConfig.tools;
          const response = await generateWithTimeout(currentModel, cleanConfig);
          console.log(`[Gemini Fallback] Success using model "${currentModel}" (without tools)`);
          return response;
        } catch (toolErr: any) {
          lastError = toolErr;
          const toolReason = isTimeoutError(toolErr)
            ? `timed out after limit (request aborted)`
            : `failed (status=${toolErr.status ?? toolErr.code ?? "unknown"}): ${toolErr.message || toolErr}`;
          console.warn(`[Gemini Shift] Retry without tools also ${toolReason} on model "${currentModel}"`);
        }
      }

      if (i < GEMINI_MODEL_CHAIN.length - 1) {
        if (deadline !== null && Date.now() >= deadline) {
          console.warn(`[Gemini Shift] Total timeout reached before shifting to next model. Aborting.`);
          break;
        }
        const nextModel = GEMINI_MODEL_CHAIN[i + 1];
        console.warn(`[Gemini Shift] Shifting to next model in chain: "${nextModel}"...`);
        continue;
      }
    }
  }

  // If all Gemini models in the chain fail, failover to Groq only if within deadline
  if (deadline !== null && Date.now() >= deadline) {
    console.warn("[Gemini Fallback] Total timeout reached. Skipping Groq failover.");
    throw lastError || new Error("Gemini fallback chain timed out before Groq failover.");
  }

  console.warn("[Gemini Fallback] All Gemini models exhausted or unavailable. Initiating Groq failover...");
  const isJson = params.config?.responseMimeType === "application/json" || !!params.config?.responseSchema;
  const groqResponse = await fallbackToGroq(params.contents, isJson);
  if (groqResponse) {
    return groqResponse;
  }

  throw lastError || new Error("All Gemini and Groq models in fallback chain failed to generate content.");
}
