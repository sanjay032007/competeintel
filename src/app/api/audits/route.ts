import { NextRequest, NextResponse } from "next/server"
import { Redis } from "@upstash/redis"
import { createClient } from "@/lib/supabase/server"
import type { AuditReport } from "@/lib/mockData"

let redisClient: Redis | null | undefined

function getRedis(): Redis | null {
  if (redisClient !== undefined) return redisClient
  const url = process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL
  const token = process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN
  if (!url || !token) {
    redisClient = null
    return null
  }
  redisClient = new Redis({ url, token })
  return redisClient
}

const USER_AUDITS_PREFIX = "competeintel:user-audits:"
const SHARED_REPORT_PREFIX = "competeintel:shared-report:"
const MAX_AUDITS_PER_USER = 50
const SHARED_TTL_SECONDS = 60 * 60 * 24 * 60 // 60 days

function mergeAudits(a: AuditReport[], b: AuditReport[]): AuditReport[] {
  const byId = new Map<string, AuditReport>()
  for (const item of [...a, ...b]) {
    if (item && typeof item.id === "string" && item.businessName) {
      byId.set(item.id, item)
    }
  }
  return Array.from(byId.values())
    .sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime())
    .slice(0, MAX_AUDITS_PER_USER)
}

export async function GET(req: NextRequest) {
  const redis = getRedis()
  const reportId = req.nextUrl.searchParams.get("reportId")?.trim()

  if (!redis) {
    return NextResponse.json({ reports: [], report: null, persisted: false })
  }

  try {
    if (reportId) {
      const shared = await redis.get<AuditReport>(`${SHARED_REPORT_PREFIX}${reportId}`)
      return NextResponse.json({ report: shared || null, persisted: true })
    }

    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user?.id) {
      return NextResponse.json({ reports: [], persisted: true })
    }

    const list = await redis.get<AuditReport[]>(`${USER_AUDITS_PREFIX}${user.id}`)
    return NextResponse.json({
      reports: Array.isArray(list) ? list : [],
      persisted: true,
    })
  } catch (err) {
    console.warn("GET /api/audits error:", err)
    return NextResponse.json({ reports: [], report: null, persisted: false })
  }
}

export async function POST(req: NextRequest) {
  const redis = getRedis()
  if (!redis) {
    return NextResponse.json({ ok: false, persisted: false })
  }

  try {
    const body = await req.json()
    const incomingList: AuditReport[] = Array.isArray(body.reports)
      ? body.reports
      : body.report
      ? [body.report]
      : []

    if (incomingList.length === 0) {
      return NextResponse.json({ ok: true, reports: [], persisted: true })
    }

    // Store shared snapshots so Share URLs work in any browser
    await Promise.all(
      incomingList
        .filter((r) => r && typeof r.id === "string")
        .map((r) =>
          redis.set(`${SHARED_REPORT_PREFIX}${r.id}`, r, { ex: SHARED_TTL_SECONDS })
        )
    )

    // Persist to authenticated user's cross-browser audit history
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()

    if (!user?.id) {
      return NextResponse.json({ ok: true, persisted: true, userScoped: false })
    }

    const userKey = `${USER_AUDITS_PREFIX}${user.id}`
    const existing = (await redis.get<AuditReport[]>(userKey)) || []
    const merged = mergeAudits(Array.isArray(existing) ? existing : [], incomingList)
    await redis.set(userKey, merged)

    return NextResponse.json({
      ok: true,
      reports: merged,
      persisted: true,
      userScoped: true,
    })
  } catch (err) {
    console.warn("POST /api/audits error:", err)
    return NextResponse.json({ ok: false, persisted: false }, { status: 500 })
  }
}
