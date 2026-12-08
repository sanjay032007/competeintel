import type { ModelRole } from "./nebiusConfig";

export interface NebiusMessage {
  role: "system" | "user" | "assistant" | "tool";
  content: string | null;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  tool_call_id?: string;
}

export interface NebiusChatOptions {
  model: string;
  role: ModelRole;
  messages: NebiusMessage[];
  temperature?: number;
  tools?: any[];
  tool_choice?: any;
  response_format?: { type: "text" | "json_object" };
  timeoutMs?: number;
  deadline?: number; // Epoch timestamp in ms for deadline clamping
}

export interface NebiusChatResponse {
  content: string;
  tool_calls?: Array<{
    id: string;
    type: "function";
    function: {
      name: string;
      arguments: string;
    };
  }>;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
  model: string;
}

/**
 * Strips reasoning tokens and blocks from raw model output.
 * Handles:
 * - <think>...</think> blocks
 * - Unclosed <think>... blocks (e.g. streaming truncation or model timeout)
 * Reasoning must never reach the UI or the verifier input.
 */
export function stripReasoning(rawText?: string | null): string {
  if (!rawText) return "";
  // 1. Remove closed <think>...</think> blocks
  let text = rawText.replace(/<think>[\s\S]*?<\/think>/gi, "");
  // 2. Remove unclosed <think> blocks (from <think> to end of text)
  text = text.replace(/<think>[\s\S]*$/gi, "");
  return text.trim();
}

/**
 * Resolves Nebius API credentials from environment variables.
 * Fails loudly with no hardcoded fallback if credentials are unset.
 */
export function getNebiusCredentials(): { apiKey: string; baseUrl: string } {
  const apiKey = process.env.NEBIUS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "NEBIUS_API_KEY is not configured in environment variables. Please provide a valid Nebius Token Factory API key."
    );
  }

  const baseUrl = process.env.NEBIUS_BASE_URL?.trim();
  if (!baseUrl) {
    throw new Error(
      "NEBIUS_BASE_URL is not configured in environment variables. Please set NEBIUS_BASE_URL (e.g. https://api.tokenfactory.nebius.com/v1)."
    );
  }

  return {
    apiKey,
    baseUrl: baseUrl.replace(/\/+$/, ""),
  };
}

/**
 * Calls Nebius Token Factory OpenAI-compatible /chat/completions endpoint using standard fetch.
 * Implements deadline clamping, reasoning stripping, and token usage logging.
 */
export async function createNebiusChatCompletion(
  options: NebiusChatOptions
): Promise<NebiusChatResponse> {
  const { apiKey, baseUrl } = getNebiusCredentials();

  // Deadline and timeout clamping
  const defaultTimeout = options.timeoutMs ?? 30000;
  let effectiveTimeoutMs = defaultTimeout;
  if (options.deadline) {
    const remainingMs = options.deadline - Date.now();
    effectiveTimeoutMs = Math.min(defaultTimeout, Math.max(100, remainingMs));
  }

  const endpoint = `${baseUrl}/chat/completions`;

  const requestBody: Record<string, any> = {
    model: options.model,
    messages: options.messages,
    temperature: options.temperature ?? 0.4,
  };

  if (options.tools && options.tools.length > 0) {
    requestBody.tools = options.tools;
    requestBody.tool_choice = options.tool_choice ?? "auto";
  }

  if (options.response_format) {
    requestBody.response_format = options.response_format;
  }

  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(effectiveTimeoutMs),
    body: JSON.stringify(requestBody),
  });

  if (!response.ok) {
    const errorBody = await response.text().catch(() => "");
    throw new Error(
      `Nebius API request failed with HTTP ${response.status} (${response.statusText}): ${errorBody}`
    );
  }

  const data = await response.json();
  const choice = data.choices?.[0];
  const message = choice?.message;

  if (!message) {
    throw new Error(`Nebius API returned empty choice from model ${options.model}`);
  }

  // Token usage logging by role
  if (data.usage) {
    console.log(
      `[Nebius Token Usage] Role: ${options.role}, Model: ${options.model}, Prompt Tokens: ${data.usage.prompt_tokens ?? 0}, Completion Tokens: ${data.usage.completion_tokens ?? 0}, Total Tokens: ${data.usage.total_tokens ?? 0}`
    );
  }

  // Strip reasoning:
  // Note: choice.message.reasoning_content (present on reasoning models) is explicitly dropped.
  const rawContent = message.content ?? "";
  const cleanContent = stripReasoning(rawContent);

  return {
    content: cleanContent,
    tool_calls: message.tool_calls && message.tool_calls.length > 0 ? message.tool_calls : undefined,
    usage: data.usage
      ? {
          prompt_tokens: data.usage.prompt_tokens ?? 0,
          completion_tokens: data.usage.completion_tokens ?? 0,
          total_tokens: data.usage.total_tokens ?? 0,
        }
      : undefined,
    model: data.model || options.model,
  };
}
