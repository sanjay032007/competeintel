import crypto from "crypto";
import { NextRequest } from "next/server";
import { getRedis, getClientIp } from "@/lib/rateLimit";
import { createClient } from "@/lib/supabase/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";

export const GUEST_AUDIT_COOKIE_NAME = "guest_audit_used";
const GUEST_AUDIT_MAX_AGE_SECONDS = 365 * 24 * 60 * 60; // 1 year

// Fallback in-memory set for IP tracking when Redis is not available or errored
const memoryGuestAuditIps = new Set<string>();

function getSecret(): string {
  return process.env.SESSION_SECRET?.trim() || "competeintel-guest-audit-secret-fallback";
}

/**
 * Creates a cryptographically signed cookie token: guest_audit_used:timestamp:signature
 */
export function createGuestAuditCookieToken(): string {
  const secret = getSecret();
  const timestamp = Math.floor(Date.now() / 1000);
  const payload = `guest_audit_used:${timestamp}`;
  const signature = crypto.createHmac("sha256", secret).update(payload).digest("hex");
  return `${payload}:${signature}`;
}

/**
 * Verifies a signed guest audit cookie. Rejects invalid formats, mismatched signatures.
 */
export function verifyGuestAuditCookie(cookieValue?: string | null): boolean {
  if (!cookieValue) return false;
  try {
    const secret = getSecret();
    const parts = cookieValue.split(":");
    if (parts.length !== 3 || parts[0] !== "guest_audit_used") {
      return false;
    }

    const [, timestamp, signature] = parts;
    const payload = `guest_audit_used:${timestamp}`;
    const expectedSignature = crypto.createHmac("sha256", secret).update(payload).digest("hex");

    const sigBuf = Buffer.from(signature, "hex");
    const expBuf = Buffer.from(expectedSignature, "hex");
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return false;
    }

    return true;
  } catch {
    return false;
  }
}

/**
 * Checks whether an IP has already used its free guest audit via Redis or in-memory fallback.
 */
export async function isGuestAuditUsedByIp(ip: string): Promise<boolean> {
  const cleanIp = ip.trim();
  if (!cleanIp) return false;

  const redis = getRedis();
  if (redis) {
    try {
      const val = await redis.get<string>(`@competeintel/guest_audit:${cleanIp}`);
      if (val) return true;
    } catch (err) {
      console.warn("[GuestAudit] Redis read error, using local fallback:", err);
    }
  }

  return memoryGuestAuditIps.has(cleanIp);
}

/**
 * Records an IP as having used its free guest audit in Redis and in-memory fallback.
 */
export async function recordGuestAuditIp(ip: string): Promise<void> {
  const cleanIp = ip.trim();
  if (!cleanIp) return;

  // Always mark in memory
  memoryGuestAuditIps.add(cleanIp);

  const redis = getRedis();
  if (redis) {
    try {
      await redis.set(`@competeintel/guest_audit:${cleanIp}`, "used", {
        ex: GUEST_AUDIT_MAX_AGE_SECONDS,
      });
      console.log(`[GuestAudit] Recorded free audit usage for IP: ${cleanIp} in Redis`);
    } catch (err) {
      console.warn("[GuestAudit] Redis write error, recorded in local fallback:", err);
    }
  } else {
    console.log(`[GuestAudit] Recorded free audit usage for IP: ${cleanIp} in memory`);
  }
}

/**
 * Main gate check for guest audits.
 * 1. Checks if request is from an authenticated user -> if so, ALWAYS ALLOWED (bypass guest gate).
 * 2. If unauthenticated, checks signed cookie AND IP address in Redis/memory store.
 * 3. Returns { allowed: false, error: "..." } if already used.
 */
export async function checkGuestAuditGate(req: NextRequest): Promise<{
  allowed: boolean;
  isGuest: boolean;
  error?: string;
  code?: string;
}> {
  // 1. Check HMAC session cookie
  const sessionCookie = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (sessionCookie) {
    const verified = verifySessionToken(sessionCookie);
    if (verified?.userId) {
      return { allowed: true, isGuest: false };
    }
  }

  // 2. Check server-side Supabase authentication
  try {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    // If authenticated, guests gate does not apply
    if (!authError && !!user) {
      return { allowed: true, isGuest: false };
    }
  } catch (err) {
    // Supabase auth check error — treat as guest
    console.warn("[GuestAudit] Auth check error, evaluating as guest:", err);
  }

  // 2. Unauthenticated Guest: Check signed cookie
  const cookieValue = req.cookies.get(GUEST_AUDIT_COOKIE_NAME)?.value;
  const cookieUsed = verifyGuestAuditCookie(cookieValue);

  // 3. Unauthenticated Guest: Check IP address in Redis/memory store
  const ip = getClientIp(req);
  const ipUsed = await isGuestAuditUsedByIp(ip);

  if (cookieUsed || ipUsed) {
    console.log(`[GuestAudit] Blocked subsequent guest audit for IP: ${ip} (cookie: ${cookieUsed}, ip: ${ipUsed})`);
    return {
      allowed: false,
      isGuest: true,
      error: "You've used your free audit. Sign up to run more.",
      code: "GUEST_AUDIT_EXHAUSTED",
    };
  }

  return { allowed: true, isGuest: true };
}

/**
 * Reset helper for testing
 */
export function resetMemoryGuestAuditForTesting(ip?: string) {
  if (ip) {
    memoryGuestAuditIps.delete(ip);
  } else {
    memoryGuestAuditIps.clear();
  }
}
