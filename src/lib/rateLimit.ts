import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

// Fallback in-memory map for environments without Upstash/KV credentials configured
interface MemoryEntry {
  count: number;
  resetTime: number;
}
const memoryStore = new Map<string, MemoryEntry>();

let redisClient: Redis | null = null;
let ratelimitInstances = new Map<string, Ratelimit>();

export function getRedis(): Redis | null {
  if (redisClient) return redisClient;
  
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (url && token) {
    redisClient = new Redis({ url, token });
    console.log("[RateLimit] Successfully initialized distributed Redis store connection.");
    return redisClient;
  }
  return null;
}

export function getRateLimitStoreType(): "redis" | "memory" {
  return getRedis() !== null ? "redis" : "memory";
}

/**
 * Distributed rate limiter with graceful in-memory fallback.
 * Uses Upstash Redis / Vercel KV across all serverless function instances when credentials exist.
 */
export async function checkRateLimit(
  identifier: string,
  limit: number = 20,
  windowMs: number = 60 * 1000
): Promise<{ success: boolean; remaining: number; resetTime: number; store: "redis" | "memory" }> {
  const redis = getRedis();

  if (redis) {
    try {
      console.log(`[RateLimit] Checking ${identifier} against distributed Redis store (Limit: ${limit})`);
      const windowSeconds = Math.max(1, Math.round(windowMs / 1000));
      const key = `${limit}_${windowSeconds}s`;

      let limiter = ratelimitInstances.get(key);
      if (!limiter) {
        limiter = new Ratelimit({
          redis,
          limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
          prefix: "@competeintel/ratelimit",
          analytics: false,
        });
        ratelimitInstances.set(key, limiter);
      }

      const result = await limiter.limit(identifier);
      return {
        success: result.success,
        remaining: result.remaining,
        resetTime: result.reset,
        store: "redis"
      };
    } catch (err) {
      console.warn("[RateLimit] Redis error, falling back to local window:", err);
    }
  }

  console.log(`[RateLimit] Checking ${identifier} against in-memory fallback (Limit: ${limit})`);

  // Fallback in-memory tracking
  const now = Date.now();
  const entry = memoryStore.get(identifier);

  if (!entry || now > entry.resetTime) {
    const resetTime = now + windowMs;
    memoryStore.set(identifier, { count: 1, resetTime });
    return { success: true, remaining: limit - 1, resetTime, store: "memory" };
  }

  if (entry.count >= limit) {
    return { success: false, remaining: 0, resetTime: entry.resetTime, store: "memory" };
  }

  entry.count += 1;
  return { success: true, remaining: limit - entry.count, resetTime: entry.resetTime, store: "memory" };
}

export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0].trim();
  }
  const realIp = req.headers.get("x-real-ip");
  if (realIp) {
    return realIp.trim();
  }
  return "127.0.0.1";
}
