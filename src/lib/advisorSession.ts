import { AuditReport } from "@/lib/mockData"

// Reports live only in client state on the dashboard, so the audit dossier is
// handed to the /advisor/[reportId] route through sessionStorage before navigation.
const STORAGE_PREFIX = "competeintel:advisor-report:"
const CHAT_STORAGE_PREFIX = "competeintel:advisor-chat:"
const MAX_STORED_MESSAGES = 50

export interface StoredAdvisorMessage {
  role: "user" | "advisor"
  content: string
  question?: string
  sources?: { title: string; uri: string }[]
  recalledMemories?: Array<{
    id: string
    documentId?: string
    competitorName?: string
    text: string
    occurredAt?: string | null
    sourceUrls?: string[]
    relevance?: string
  }>
  detectedChanges?: Array<{
    competitorName: string
    category: string
    summary: string
  }>
}

interface StoredAdvisorConversation {
  reportId: string
  businessName: string
  userId: string
  updatedAt: string
  messages: StoredAdvisorMessage[]
}

function getChatStorageKey(reportId: string, userId?: string | null): string {
  const scope = userId && userId.trim() ? userId.trim() : "guest"
  return `${CHAT_STORAGE_PREFIX}${scope}:${reportId}`
}

export function stashAdvisorReport(report: AuditReport) {
  try {
    sessionStorage.setItem(STORAGE_PREFIX + report.id, JSON.stringify(report))
  } catch {}
  try {
    localStorage.setItem(STORAGE_PREFIX + report.id, JSON.stringify(report))
  } catch {}
}

export function retrieveAdvisorReport(reportId: string): AuditReport | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_PREFIX + reportId) || localStorage.getItem(STORAGE_PREFIX + reportId)
    if (!raw) return null
    const parsed = JSON.parse(raw) as AuditReport
    if (!parsed || parsed.id !== reportId || !Array.isArray(parsed.competitors)) return null
    return parsed
  } catch {
    return null
  }
}

export function loadAdvisorMessages(
  reportId: string,
  userId?: string | null
): StoredAdvisorMessage[] | null {
  if (typeof window === "undefined" || !reportId) return null
  try {
    const raw = localStorage.getItem(getChatStorageKey(reportId, userId))
    if (!raw) return null
    const parsed = JSON.parse(raw) as StoredAdvisorConversation
    if (!parsed || !Array.isArray(parsed.messages) || parsed.messages.length === 0) {
      return null
    }
    return parsed.messages
  } catch {
    return null
  }
}

export function saveAdvisorMessages(
  reportId: string,
  businessName: string,
  userId: string | null | undefined,
  messages: StoredAdvisorMessage[]
) {
  if (typeof window === "undefined" || !reportId || messages.length === 0) return
  try {
    const payload: StoredAdvisorConversation = {
      reportId,
      businessName,
      userId: userId && userId.trim() ? userId.trim() : "guest",
      updatedAt: new Date().toISOString(),
      messages: messages.slice(-MAX_STORED_MESSAGES),
    }
    localStorage.setItem(getChatStorageKey(reportId, userId), JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAdvisorMessages(reportId: string, userId?: string | null) {
  if (typeof window === "undefined" || !reportId) return
  try {
    localStorage.removeItem(getChatStorageKey(reportId, userId))
  } catch {}
}

export function listAdvisorConversationsForWorkspace(
  businessName: string,
  userId?: string | null
): StoredAdvisorConversation[] {
  if (typeof window === "undefined" || !businessName) return []
  const scope = userId && userId.trim() ? userId.trim() : "guest"
  const prefix = `${CHAT_STORAGE_PREFIX}${scope}:`
  const results: StoredAdvisorConversation[] = []

  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i)
      if (!key || !key.startsWith(prefix)) continue
      const raw = localStorage.getItem(key)
      if (!raw) continue
      const parsed = JSON.parse(raw) as StoredAdvisorConversation
      if (
        parsed &&
        parsed.businessName?.toLowerCase() === businessName.toLowerCase() &&
        Array.isArray(parsed.messages) &&
        parsed.messages.some((m) => m.role === "user")
      ) {
        results.push(parsed)
      }
    }
    results.sort((a, b) => Date.parse(b.updatedAt) - Date.parse(a.updatedAt))
  } catch {
    return []
  }

  return results
}
