import { NextRequest, NextResponse } from "next/server"
import { Redis } from "@upstash/redis"
import { createClient } from "@/lib/supabase/server"
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth"
import {
  ensureCompetitorBank,
  getCompetitorBankId,
  getHindsightClient,
} from "@/lib/hindsight/client"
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
const SHARED_HINDSIGHT_BANK = "ci_shared_audits_archive"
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
    if (item && typeof item.id === "string" && item.businessName && Array.isArray(item.competitors)) {
      byId.set(item.id, item)
    }
  }
  return Array.from(byId.values())
    .sort((x, y) => new Date(y.createdAt).getTime() - new Date(x.createdAt).getTime())
    .slice(0, MAX_AUDITS_PER_USER)
}

function safeParseAuditReport(raw: string | undefined | null): AuditReport | null {
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as AuditReport
    if (parsed && typeof parsed.id === "string" && parsed.businessName && Array.isArray(parsed.competitors)) {
      return parsed
    }
    return null
  } catch {
    return null
  }
}

async function saveReportsToHindsight(bankId: string, reports: AuditReport[]): Promise<boolean> {
  const client = getHindsightClient()
  if (!client) return false
  const ready = await ensureCompetitorBank(bankId, { timeoutMs: 6000 })
  if (!ready) return false

  const results = await Promise.allSettled(
    reports.map((report) =>
      client.retain(bankId, JSON.stringify(report), {
        documentId: `audit-${report.id}`,
        async: false,
        tags: ["audit-report"],
        metadata: {
          reportId: report.id,
          businessName: report.businessName,
          createdAt: report.createdAt,
        },
        signal: AbortSignal.timeout(10000),
      })
    )
  )
  return results.some((r) => r.status === "fulfilled")
}

async function listReportsFromHindsight(bankId: string): Promise<AuditReport[]> {
  const client = getHindsightClient()
  if (!client) return []
  try {
    const listRes = await client.listDocuments(bankId, {
      limit: MAX_AUDITS_PER_USER,
      signal: AbortSignal.timeout(6000),
    })
    const docItems = Array.isArray(listRes?.items) ? listRes.items : []
    if (docItems.length === 0) return []

    const fetched = await Promise.allSettled(
      docItems.slice(0, MAX_AUDITS_PER_USER).map((item) =>
        client.getDocument(bankId, item.id, {
          signal: AbortSignal.timeout(5000),
        })
      )
    )
    return fetched
      .map((res) => (res.status === "fulfilled" ? safeParseAuditReport(res.value?.original_text) : null))
      .filter((r): r is AuditReport => Boolean(r))
  } catch {
    return []
  }
}

async function getSingleReportFromHindsight(bankId: string, reportId: string): Promise<AuditReport | null> {
  const client = getHindsightClient()
  if (!client) return null
  try {
    const doc = await client.getDocument(bankId, `audit-${reportId}`, {
      signal: AbortSignal.timeout(5000),
    })
    return safeParseAuditReport(doc?.original_text)
  } catch {
    return null
  }
}

export async function GET(req: NextRequest) {
  const redis = getRedis()
  const hindsightAvailable = Boolean(getHindsightClient())
  const reportId = req.nextUrl.searchParams.get("reportId")?.trim()

  if (!redis && !hindsightAvailable) {
    return NextResponse.json({ reports: [], report: null, persisted: false })
  }

  try {
    if (reportId) {
      let report: AuditReport | null = null
      if (redis) {
        try {
          report = await redis.get<AuditReport>(`${SHARED_REPORT_PREFIX}${reportId}`)
        } catch {}
      }
      if (!report && hindsightAvailable) {
        report = await getSingleReportFromHindsight(SHARED_HINDSIGHT_BANK, reportId)
      }
      return NextResponse.json({ report: report || null, persisted: true })
    }

    const userId = await resolveAuthenticatedUserId(req)
    if (!userId) {
      return NextResponse.json({ reports: [], persisted: true })
    }

    let redisReports: AuditReport[] = []
    if (redis) {
      try {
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
        redisReports = mergeAudits(fromIds, fromLegacy)
      } catch {
        // Redis unavailable — fall back to Hindsight Cloud
      }
    }

    const hindsightReports = hindsightAvailable
      ? await listReportsFromHindsight(getCompetitorBankId(userId, "audits-archive"))
      : []

    const merged = mergeAudits(hindsightReports, redisReports)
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
  const hindsightAvailable = Boolean(getHindsightClient())
  if (!redis && !hindsightAvailable) {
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

    const userId = await resolveAuthenticatedUserId(req)
    let persistedAnywhere = false

    // 1. Primary persistent store: Hindsight Cloud (shared archive + user-isolated bank)
    if (hindsightAvailable) {
      const [sharedOk, userOk] = await Promise.all([
        saveReportsToHindsight(SHARED_HINDSIGHT_BANK, validIncoming).catch(() => false),
        userId
          ? saveReportsToHindsight(getCompetitorBankId(userId, "audits-archive"), validIncoming).catch(() => false)
          : Promise.resolve(false),
      ])
      if (sharedOk || userOk) persistedAnywhere = true
    }

    // 2. Optional Redis cache (gracefully ignored if Redis endpoint is unreachable)
    if (redis) {
      try {
        await Promise.all(
          validIncoming.map((r) =>
            redis.set(`${SHARED_REPORT_PREFIX}${r.id}`, r, { ex: REPORT_TTL_SECONDS })
          )
        )
        if (userId) {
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
        }
        persistedAnywhere = true
      } catch {
        // Redis unreachable — Hindsight Cloud already persisted the reports
      }
    }

    return NextResponse.json({
      ok: persistedAnywhere,
      persisted: persistedAnywhere,
      userScoped: Boolean(userId),
    })
  } catch (err) {
    console.warn("POST /api/audits error:", err)
    return NextResponse.json({ ok: false, persisted: false }, { status: 500 })
  }
}
