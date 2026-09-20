"use client"

import { use, useEffect, useState } from "react"
import Navbar from "@/components/navbar"
import { AdvisorWorkspace } from "@/components/advisor-workspace"
import { AuditReport } from "@/lib/mockData"
import { retrieveAdvisorReport } from "@/lib/advisorSession"

export default function AdvisorPage({
  params,
}: {
  params: Promise<{ reportId: string }>
}) {
  const { reportId } = use(params)

  // undefined = still resolving, null = no completed audit found for this id
  const [report, setReport] = useState<AuditReport | null | undefined>(undefined)

  useEffect(() => {
    // Reports live in dashboard client state; the dashboard stashes the audit
    // dossier here before navigating.
    const stashed = retrieveAdvisorReport(reportId)
    if (stashed) {
      setReport(stashed)
      return
    }
    setReport(null)
  }, [reportId])

  return (
    <main className="h-svh flex flex-col bg-background text-foreground paper-grid">
      <Navbar />
      <div className="flex flex-col flex-1 min-h-0 pt-16">
        {report === undefined ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <div className="w-full max-w-md space-y-4">
              <div className="h-5 w-48 rounded bg-accent animate-pulse" />
              <div className="h-32 rounded-2xl border border-border bg-card animate-pulse" />
              <div className="h-32 rounded-2xl border border-border bg-card animate-pulse" />
            </div>
          </div>
        ) : (
          <AdvisorWorkspace report={report} />
        )}
      </div>
    </main>
  )
}
