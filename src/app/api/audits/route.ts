import { NextRequest, NextResponse } from "next/server"
import { Redis } from "@upstash/redis"
import { createClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth"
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
const USER_AUDIT_IDS_PREFIX = "competeintel:user-audit-ids:"
const SHARED_REPORT_PREFIX = "competeintel:shared-report:"
const MAX_AUDITS_PER_USER = 50
const REPORT_TTL_SECONDS = 60 * 60 * 24 * 90 // 90 days

async function resolveAuthenticatedUserId(req: NextRequest): Promise<string | null> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (user?.id) return user.id
  } catch {
    // Fall through to signed session cookie check
  }

  try {
    const token = req.cookies.get(SESSION_COOKIE_NAME)?.value
    if (token) {
      const verified = verifySessionToken(token)
      if (verified?.userId) return verified.userId
    }
  } catch {
    // Ignore missing/invalid session token
  }
  return null
}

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

    const userId = await resolveAuthenticatedUserId(req)
    if (!userId) {
      return NextResponse.json({ reports: [], persisted: true })
    }

    const [idList, legacyList] = await Promise.all([
      redis.get<string[]>(`${USER_AUDIT_IDS_PREFIX}${userId}`),
      redis.get<AuditReport[]>(`${USER_AUDITS_PREFIX}${userId}`),
    ])

    const ids = Array.isArray(idList) ? idList.filter((id) => typeof id === "string" && id.trim()) : []
    const perReportResults =
      ids.length > 0
        ? await Promise.all(ids.map((id) => redis.get<AuditReport>(`${SHARED_REPORT_PREFIX}${id}`)))
        : []

    const fromIds = perReportResults.filter((r): r is AuditReport => Boolean(r && r.id && r.businessName))
    const fromLegacy = Array.isArray(legacyList) ? legacyList : []
    const merged = mergeAudits(fromIds, fromLegacy)

    return NextResponse.json({
      reports: merged,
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

    const validIncoming = incomingList.filter((r) => r && typeof r.id === "string" && r.businessName)
    if (validIncoming.length === 0) {
      return NextResponse.json({ ok: true, reports: [], persisted: true })
    }

    // Store each report individually so single-key size limits never drop user history
    await Promise.all(
      validIncoming.map((r) =>
        redis.set(`${SHARED_REPORT_PREFIX}${r.id}`, r, { ex: REPORT_TTL_SECONDS })
      )
    )

    const userId = await resolveAuthenticatedUserId(req)
    if (!userId) {
      return NextResponse.json({ ok: true, persisted: true, userScoped: false })
    }

    const idsKey = `${USER_AUDIT_IDS_PREFIX}${userId}`
    const existingIds = (await redis.get<string[]>(idsKey)) || []
    const legacyList = (await redis.get<AuditReport[]>(`${USER_AUDITS_PREFIX}${userId}`)) || []

    const seen = new Set<string>()
    const combinedIds: string[] = []
    for (const id of [
      ...validIncoming.map((r) => r.id),
      ...(Array.isArray(existingIds) ? existingIds : []),
      ...(Array.isArray(legacyList) ? legacyList.map((r) => r?.id).filter(Boolean) : []),
    ]) {
      if (typeof id === "string" && id && !seen.has(id)) {
        seen.add(id)
        combinedIds.push(id)
      }
    }

    await redis.set(idsKey, combinedIds.slice(0, MAX_AUDITS_PER_USER))

    return NextResponse.json({
      ok: true,
      persisted: true,
      userScoped: true,
      count: combinedIds.length,
    })
  } catch (err) {
    console.warn("POST /api/audits error:", err)
    return NextResponse.json({ ok: false, persisted: false }, { status: 500 })
  }
}
