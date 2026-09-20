import { AuditReport } from "@/lib/mockData"

// Reports live only in client state on the dashboard, so the audit dossier is
// handed to the /advisor/[reportId] route through sessionStorage before navigation.
const STORAGE_PREFIX = "competeintel:advisor-report:"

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
