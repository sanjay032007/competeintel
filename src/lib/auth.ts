import crypto from "crypto";
import type { User as SupabaseUser } from "@supabase/supabase-js";

export interface UserPublic {
  id: string;
  name: string;
  email: string;
  createdAt: string;
}

/**
 * Retrieves the cryptographic secret used for signing session tokens.
 * Throws a startup/runtime error if SESSION_SECRET is not set in environment variables.
 * Fails loudly — never silently falls back to a known value.
 */
export function getSessionSecret(): string {
  const secret = process.env.SESSION_SECRET?.trim();
  if (!secret) {
    throw new Error("SESSION_SECRET is not set");
  }
  return secret;
}

export const SESSION_COOKIE_NAME = "competeintel_session";
const SESSION_MAX_AGE_SECONDS = 7 * 24 * 60 * 60; // 7 days

/**
 * Creates a cryptographically signed session token: userId:expiresAt:signature
 */
export function createSessionToken(userId: string): string {
  const secret = getSessionSecret();
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_MAX_AGE_SECONDS;
  const payload = `${userId}:${expiresAt}`;
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}:${signature}`;
}

/**
 * Verifies a signed session token. Rejects invalid formats, expired timestamps,
 * or mismatched HMAC signatures using timing-safe comparison.
 */
export function verifySessionToken(token: string): { userId: string } | null {
  try {
    const secret = getSessionSecret();
    const parts = token.split(":");
    if (parts.length !== 3) return null;

    const [userId, expiresAtStr, signature] = parts;
    const expiresAt = parseInt(expiresAtStr, 10);
    if (isNaN(expiresAt) || expiresAt < Math.floor(Date.now() / 1000)) {
      return null;
    }

    const payload = `${userId}:${expiresAtStr}`;
    const expectedSignature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expectedSignature, "hex");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    return { userId };
  } catch {
    return null;
  }
}

/**
 * Maps a Supabase Auth User object to the application's UserPublic model.
 */
export function mapSupabaseUserToPublic(user: SupabaseUser | null | undefined): UserPublic | null {
  if (!user) return null;
  const name =
    user.user_metadata?.name ||
    user.user_metadata?.full_name ||
    user.email?.split("@")[0] ||
    "User";

  return {
    id: user.id,
    name,
    email: user.email || "",
    createdAt: user.created_at || new Date().toISOString(),
  };
}
