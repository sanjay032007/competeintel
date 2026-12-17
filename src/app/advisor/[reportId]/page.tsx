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
    <main className="h-svh flex flex-col bg-background text-foreground">
      <Navbar />
      <div className="flex flex-col flex-1 min-h-0 pt-16">
        {report === undefined ? (
          <div className="flex flex-1 min-h-0 w-full" aria-busy="true" aria-label="Loading advisor workspace">
            {/* Sidebar Skeleton */}
            <aside className="hidden lg:flex w-76 shrink-0 flex-col border-r border-border/70 bg-card/60 p-4 space-y-5">
              <div className="flex items-center gap-3 pb-4 border-b border-border/70">
                <div className="h-9 w-9 rounded-full bg-muted animate-pulse shrink-0" />
                <div className="space-y-1.5 flex-1 min-w-0">
                  <div className="h-3.5 w-24 bg-muted animate-pulse rounded" />
                  <div className="h-2.5 w-32 bg-muted/60 animate-pulse rounded" />
                </div>
              </div>
              <div className="space-y-3">
                <div className="h-3 w-28 bg-muted animate-pulse rounded" />
                <div className="space-y-2">
                  {[1, 2, 3, 4].map((i) => (
                    <div key={i} className="p-3 rounded-xl border border-border/60 bg-muted/20 space-y-1.5">
                      <div className="h-3 w-20 bg-muted animate-pulse rounded" />
                      <div className="h-2.5 w-full bg-muted/50 animate-pulse rounded" />
                    </div>
                  ))}
                </div>
              </div>
            </aside>

            {/* Chat Area Skeleton */}
            <section className="flex-1 flex flex-col bg-background min-w-0">
              <header className="shrink-0 h-15 border-b border-border/70 flex items-center justify-between px-6 bg-card/80">
                <div className="space-y-1">
                  <div className="h-4 w-32 bg-muted animate-pulse rounded" />
                  <div className="h-2.5 w-48 bg-muted/60 animate-pulse rounded" />
                </div>
                <div className="h-8 w-16 bg-muted animate-pulse rounded-full" />
              </header>
              <div className="flex-1 p-6 space-y-4 max-w-3xl mx-auto w-full">
                <div className="flex items-start gap-3">
                  <div className="h-8 w-8 rounded-full bg-muted animate-pulse shrink-0 mt-0.5" />
                  <div className="h-24 flex-1 rounded-2xl border border-border/80 bg-card animate-pulse" />
                </div>
              </div>
              <div className="shrink-0 border-t border-border/70 bg-card/80 p-4">
                <div className="max-w-3xl mx-auto h-11 rounded-2xl border border-border bg-background animate-pulse" />
              </div>
            </section>
          </div>
        ) : (
          <AdvisorWorkspace report={report} />
        )}
      </div>
    </main>
  )
}
