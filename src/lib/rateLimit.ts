import { Redis } from "@upstash/redis";
import { Ratelimit } from "@upstash/ratelimit";

// Fallback in-memory map for environments without Upstash/KV credentials or during outages
interface MemoryEntry {
  count: number;
  resetTime: number;
}
const memoryStore = new Map<string, MemoryEntry>();
const MEMORY_MAX_ENTRIES = 5000;

let redisClient: Redis | null = null;
let redisDisabledUntil = 0;
const REDIS_COOLDOWN_MS = 5 * 60 * 1000; // 5-minute circuit breaker on dead/unreachable Redis
const ratelimitInstances = new Map<string, Ratelimit>();

export function getRedis(): Redis | null {
  if (Date.now() < redisDisabledUntil) {
    return null;
  }
  if (redisClient) return redisClient;

  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN;

  if (url && token) {
    redisClient = new Redis({ url, token });
    return redisClient;
  }
  return null;
}

export function getRateLimitStoreType(): "redis" | "memory" {
  return getRedis() !== null ? "redis" : "memory";
}

function pruneMemoryStore(now: number) {
  if (memoryStore.size < MEMORY_MAX_ENTRIES) return;
  for (const [k, v] of memoryStore.entries()) {
    if (now > v.resetTime) memoryStore.delete(k);
  }
}

/**
 * Distributed rate limiter with circuit-breaker + graceful in-memory fallback.
 * If Redis is unreachable/dead, trips a 5-minute circuit breaker so concurrent users
 * never block waiting on DNS/TCP timeouts.
 */
export async function checkRateLimit(
  identifier: string,
  limit: number = 30,
  windowMs: number = 60 * 1000
): Promise<{ success: boolean; remaining: number; resetTime: number; store: "redis" | "memory" }> {
  const redis = getRedis();

  if (redis) {
    try {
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

      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Redis rate limit check timed out")), 1500)
      );
      const result = await Promise.race([limiter.limit(identifier), timeoutPromise]);

      return {
        success: result.success,
        remaining: result.remaining,
        resetTime: result.reset,
        store: "redis",
      };
    } catch (err) {
      redisDisabledUntil = Date.now() + REDIS_COOLDOWN_MS;
      console.warn("[RateLimit] Redis unreachable — tripping 5m circuit breaker and using in-memory store:", (err as Error)?.message || err);
    }
  }

  // Fast in-memory fallback (isolated per identifier)
  const now = Date.now();
  pruneMemoryStore(now);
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

/**
 * Returns a per-user identifier when authenticated (so multiple users behind the same
 * Wi-Fi/NAT never collide or rate-limit each other), falling back to client IP for guests.
 */
export function getRateLimitIdentifier(req: Request, userId?: string | null): string {
  if (userId && userId.trim()) {
    return `user:${userId.trim()}`;
  }
  return `ip:${getClientIp(req)}`;
}
