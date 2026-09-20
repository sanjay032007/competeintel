import { NextResponse } from "next/server";
import { getRateLimitStoreType } from "@/lib/rateLimit";

export async function GET() {
  const store = getRateLimitStoreType();
  const hasUpstashUrl = Boolean(process.env.UPSTASH_REDIS_REST_URL);
  const hasUpstashToken = Boolean(process.env.UPSTASH_REDIS_REST_TOKEN);
  const hasVercelKvUrl = Boolean(process.env.KV_REST_API_URL);
  const hasVercelKvToken = Boolean(process.env.KV_REST_API_TOKEN);

  return NextResponse.json({
    status: "ok",
    store,
    isDistributed: store === "redis",
    env: {
      hasUpstashUrl,
      hasUpstashToken,
      hasVercelKvUrl,
      hasVercelKvToken,
    },
    message:
      store === "redis"
        ? "Connected to distributed Redis store (Upstash/Vercel KV)."
        : "Running on in-memory fallback. Configure UPSTASH_REDIS_REST_URL or KV_REST_API_URL to enable distributed rate limiting.",
  });
}
