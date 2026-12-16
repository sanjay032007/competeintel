import { createHash } from "node:crypto";
import { HindsightClient, HindsightError, type VersionResponse } from "@vectorize-io/hindsight-client";

export interface HindsightConnectionStatus {
  ok: boolean;
  configured: boolean;
  hasApiKey: boolean;
  hasBaseUrl: boolean;
  baseOrigin: string | null;
  version?: VersionResponse;
  error?: string;
}

let cachedClient: HindsightClient | null = null;
let cachedConfigKey = "";
const initializedBanks = new Set<string>();

export const COMPETITIVE_INTEL_REFLECT_MISSION =
  "You are a competitive intelligence analyst for CompeteIntel. Track historical competitor pricing plans, product features, positioning shifts, and market observations over time. Always preserve observation dates, source URLs, and verification status, and clearly distinguish historical observations from current verified facts.";

const FORBIDDEN_USER_IDS = new Set(["anonymous", "anon", "guest", "public", "default", "null", "undefined"]);

function assertServerOnly() {
  if (typeof window !== "undefined") {
    throw new Error("Hindsight client must only be used on the server.");
  }
}

function parseSafeHttpOrigin(rawUrl: string): string | null {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function sanitizeHindsightError(err: unknown): string {
  if (err instanceof HindsightError) {
    return err.statusCode
      ? `Hindsight API returned HTTP ${err.statusCode}.`
      : "Hindsight API request failed.";
  }
  if (err instanceof Error) {
    if (err.name === "TimeoutError" || err.name === "AbortError") {
      return "Hindsight connection timed out.";
    }
    return "Unable to reach Hindsight endpoint.";
  }
  return "Unknown Hindsight connection error.";
}

/**
 * Reads Hindsight Cloud configuration from server environment variables.
 * Never exposes credentials to client code.
 */
export function getHindsightConfig(): {
  apiKey: string | undefined;
  baseUrl: string | undefined;
  baseOrigin: string | null;
  isConfigured: boolean;
} {
  assertServerOnly();
  const apiKey = process.env.HINDSIGHT_API_KEY?.trim() || undefined;
  const rawBaseUrl = process.env.HINDSIGHT_BASE_URL?.trim().replace(/\/+$/, "") || undefined;
  const baseOrigin = rawBaseUrl ? parseSafeHttpOrigin(rawBaseUrl) : null;
  const baseUrl = rawBaseUrl && baseOrigin ? rawBaseUrl : undefined;

  return {
    apiKey,
    baseUrl,
    baseOrigin,
    isConfigured: Boolean(apiKey && baseUrl),
  };
}

/**
 * Returns a configured HindsightClient instance, or null if Hindsight is not configured.
 * Gracefully returns null instead of throwing so CompeteIntel continues working if Hindsight is absent.
 */
export function getHindsightClient(): HindsightClient | null {
  assertServerOnly();
  const { apiKey, baseUrl, isConfigured } = getHindsightConfig();
  if (!isConfigured || !apiKey || !baseUrl) {
    return null;
  }

  const configKey = `${baseUrl}::${createHash("sha256").update(apiKey).digest("hex").slice(0, 12)}`;
  if (!cachedClient || cachedConfigKey !== configKey) {
    cachedClient = new HindsightClient({
      baseUrl,
      apiKey,
      userAgent: "competeintel/0.1.0",
    });
    cachedConfigKey = configKey;
  }

  return cachedClient;
}

/**
 * Builds a strict, collision-resistant, tenant-isolated Hindsight bank ID scoped to
 * an authenticated Supabase user ID and a validated workspace identifier.
 */
export function getCompetitorBankId(userId: string, workspaceKey: string): string {
  const normalizedUser = userId.trim();
  const normalizedWorkspace = workspaceKey.trim();

  if (!normalizedUser || FORBIDDEN_USER_IDS.has(normalizedUser.toLowerCase())) {
    throw new Error("Cannot construct Hindsight bank ID without an authenticated Supabase userId.");
  }
  if (!normalizedWorkspace) {
    throw new Error("Cannot construct Hindsight bank ID without a valid workspace identifier.");
  }

  const sanitize = (val: string, maxLen: number) =>
    val
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, maxLen) || "ws";

  const safeUser = sanitize(normalizedUser, 24);
  const safeWorkspace = sanitize(normalizedWorkspace, 24);
  const collisionHash = createHash("sha256")
    .update(`${normalizedUser}::${normalizedWorkspace}`)
    .digest("hex")
    .slice(0, 10);

  return `ci_${safeUser}_${safeWorkspace}_${collisionHash}`;
}

/**
 * Validates and authorizes a requested workspace identifier for an authenticated Supabase user.
 * Security rules:
 * - Derives identity strictly from the verified Supabase `userId` (rejects guests/placeholders).
 * - NEVER reads or trusts client-editable `user_metadata`.
 * - Enforces server-managed `app_metadata.authorized_workspaces` when configured.
 * - Enforces RLS-backed `workspace_members` table membership when present in Supabase.
 * - Rejects forged bank IDs (`ci_*`), path traversal (`..`, `/`, `\`), and cross-owner access.
 */
export async function resolveAuthorizedWorkspaceKey(params: {
  userId: string;
  appMetadata?: Record<string, unknown> | null;
  requestedWorkspaceKey?: string | null;
  fallbackName?: string | null;
  workspaceOwnerId?: string | null;
  supabase?: {
    from: (table: string) => any;
  } | null;
}): Promise<string | null> {
  const normalizedUser = params.userId.trim();
  if (!normalizedUser || FORBIDDEN_USER_IDS.has(normalizedUser.toLowerCase())) {
    return null;
  }

  if (params.workspaceOwnerId && params.workspaceOwnerId.trim() !== normalizedUser) {
    return null;
  }

  const rawCandidate =
    params.requestedWorkspaceKey?.trim() || params.fallbackName?.trim() || "";
  if (!rawCandidate) {
    return null;
  }

  // Strip control characters and reject forged bank IDs or path traversal
  const cleaned = rawCandidate.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  if (
    !cleaned ||
    /^ci_/i.test(cleaned) ||
    cleaned.includes("..") ||
    cleaned.includes("/") ||
    cleaned.includes("\\")
  ) {
    return null;
  }

  const normalizedKey = cleaned.slice(0, 120);

  // 1. Trusted server-managed app_metadata allowlist (never user_metadata)
  const appAllowlist = params.appMetadata?.authorized_workspaces;
  if (Array.isArray(appAllowlist)) {
    const allowed = appAllowlist.some(
      (item) => typeof item === "string" && item.trim().toLowerCase() === normalizedKey.toLowerCase()
    );
    return allowed ? normalizedKey : null;
  }

  // 2. Trusted server-side database membership table with RLS (if provisioned)
  if (params.supabase) {
    try {
      const { data, error } = await params.supabase
        .from("workspace_members")
        .select("workspace_key")
        .eq("user_id", normalizedUser)
        .eq("workspace_key", normalizedKey)
        .maybeSingle();

      if (!error) {
        return data ? normalizedKey : null;
      }

      const code = (error as { code?: string }).code;
      const msg = ((error as { message?: string }).message || "").toLowerCase();
      const tableMissing =
        code === "42P01" ||
        code === "PGRST205" ||
        msg.includes("does not exist") ||
        msg.includes("could not find the table");

      if (!tableMissing) {
        return null;
      }
    } catch {
      return null;
    }
  }

  return normalizedKey;
}

/**
 * Idempotently initializes a tenant-isolated Hindsight bank using `createBank()`
 * and configures `reflectMission` for competitive intelligence.
 */
export async function ensureCompetitorBank(
  bankId: string,
  options?: { timeoutMs?: number }
): Promise<boolean> {
  assertServerOnly();
  if (initializedBanks.has(bankId)) {
    return true;
  }

  const client = getHindsightClient();
  if (!client) {
    return false;
  }

  const timeoutMs = options?.timeoutMs ?? 6000;
  try {
    await client.createBank(bankId, {
      reflectMission: COMPETITIVE_INTEL_REFLECT_MISSION,
      enableObservations: true,
      enableTextSearch: true,
      enableTemporalRetrieval: true,
      enableGraphRetrieval: true,
      signal: AbortSignal.timeout(timeoutMs),
    });
    initializedBanks.add(bankId);
    return true;
  } catch (err: unknown) {
    console.warn("[Hindsight] Failed to initialize bank:", sanitizeHindsightError(err));
    return false;
  }
}

/**
 * Non-destructive Phase 1 connection test using `client.getVersion()`.
 * Never exposes `HINDSIGHT_API_KEY` or raw upstream error/stack payloads.
 */
export async function testHindsightConnection(
  timeoutMs = 8000
): Promise<HindsightConnectionStatus> {
  assertServerOnly();
  const { apiKey, baseUrl, baseOrigin, isConfigured } = getHindsightConfig();

  if (!isConfigured || !baseUrl) {
    const invalidUrl = Boolean(process.env.HINDSIGHT_BASE_URL?.trim()) && !baseOrigin;
    return {
      ok: false,
      configured: false,
      hasApiKey: Boolean(apiKey),
      hasBaseUrl: Boolean(process.env.HINDSIGHT_BASE_URL?.trim()),
      baseOrigin,
      error: invalidUrl
        ? "HINDSIGHT_BASE_URL must be a valid http(s) URL."
        : "Hindsight is not configured. Set HINDSIGHT_API_KEY and HINDSIGHT_BASE_URL in server environment variables.",
    };
  }

  const client = getHindsightClient();
  if (!client) {
    return {
      ok: false,
      configured: false,
      hasApiKey: Boolean(apiKey),
      hasBaseUrl: true,
      baseOrigin,
      error: "Failed to initialize HindsightClient.",
    };
  }

  try {
    const version = await client.getVersion({
      signal: AbortSignal.timeout(timeoutMs),
    });

    return {
      ok: true,
      configured: true,
      hasApiKey: true,
      hasBaseUrl: true,
      baseOrigin,
      version,
    };
  } catch (err: unknown) {
    return {
      ok: false,
      configured: true,
      hasApiKey: true,
      hasBaseUrl: true,
      baseOrigin,
      error: sanitizeHindsightError(err),
    };
  }
}
