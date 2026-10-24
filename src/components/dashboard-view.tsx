"use client"

import React, { useRef } from "react"
import { motion, useReducedMotion } from "framer-motion"
import { AuditReport } from "@/lib/mockData"
import { Button } from "@/components/ui/button"
import { Plus, Search, ShieldCheck, CheckCircle2, MessageSquare, AlertCircle, LogIn, ArrowUpRight } from "lucide-react"
import { formatDate, formatDateTime } from "@/lib/utils"
import { MOTION } from "@/lib/motion"
import { Footer } from "@/components/footer"

interface DisplayAuditReport extends AuditReport {
  runCount?: number
}

interface DashboardViewProps {
  reports: AuditReport[]
  displayReports: DisplayAuditReport[]
  totalCompetitorsCount: number
  isLoading: boolean
  searchQuery: string
  setSearchQuery: (query: string) => void
  hasUsedFreeAudit: boolean
  user: any
  onStartAudit: () => void
  onSelectReport: (report: AuditReport) => void
  onOpenAuth: () => void
}

export default function DashboardView({
  reports,
  displayReports,
  totalCompetitorsCount,
  isLoading,
  searchQuery,
  setSearchQuery,
  hasUsedFreeAudit,
  user,
  onStartAudit,
  onSelectReport,
  onOpenAuth
}: DashboardViewProps) {
  const prefersReducedMotion = useReducedMotion()
  const hasMountedRef = useRef(false)

  React.useEffect(() => {
    hasMountedRef.current = true
  }, [])

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-4 pb-4 border-b border-border">
        <div>
          <h1 className="text-xl sm:text-2xl font-semibold text-foreground tracking-tight">Audits</h1>
          <p className="text-xs text-muted-foreground mt-0.5">Competitor intelligence reports and positioning matrices</p>
        </div>
        <Button
          onClick={onStartAudit}
          className="group gap-2.5 h-10 px-5 rounded-full cursor-pointer shadow-sm active:scale-[0.98] transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
        >
          <span>New audit</span>
          <span className="w-5 h-5 rounded-full bg-white/20 dark:bg-black/20 flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105">
            <Plus className="h-3.5 w-3.5" />
          </span>
        </Button>
      </div>

      {/* Compact Stats Row with Double-Bezel Architecture */}
      <div className="grid grid-cols-3 gap-3 sm:gap-4">
        {[
          { label: "Audits completed", val: reports.length },
          { label: "Websites indexed", val: totalCompetitorsCount + reports.length },
          { label: "Search grounding", val: "Active" }
        ].map((stat, sidx) => (
          <motion.div
            key={sidx}
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 16, scale: 0.98 }}
            whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1], delay: sidx * 0.06 }}
            className="p-1 rounded-2xl border border-border/80 bg-muted/20 transition-all duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] hover:border-foreground/25 hover:shadow-2xs card-scroll-reveal"
          >
            <div className="p-3.5 sm:p-4 rounded-[calc(1rem-2px)] bg-card border border-border/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
              <div className="text-xs text-muted-foreground">{stat.label}</div>
              <div className="text-xl sm:text-2xl font-semibold text-foreground mt-1">{stat.val}</div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Guest status inline notice */}
      {!user && (
        hasUsedFreeAudit ? (
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 16 }}
            whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 rounded-lg border border-border bg-card text-xs gap-3 card-scroll-reveal"
          >
            <div className="flex items-center gap-2 text-muted-foreground">
              <AlertCircle className="h-4 w-4 shrink-0 text-foreground" />
              <span>You've used your free guest audit. Sign in to run unlimited competitive reports.</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onOpenAuth}
              className="gap-1.5 shrink-0 hover:border-foreground/20 active:scale-[0.98] transition-all duration-[120ms]"
            >
              <LogIn className="h-3.5 w-3.5" />
              <span>Sign in</span>
            </Button>
          </motion.div>
        ) : (
          <motion.div
            initial={prefersReducedMotion ? undefined : { opacity: 0, y: 16 }}
            whileInView={prefersReducedMotion ? undefined : { opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.2 }}
            transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
            className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 rounded-lg border border-border bg-card text-xs gap-3 card-scroll-reveal"
          >
            <div className="flex items-center gap-2 text-muted-foreground">
              <ShieldCheck className="h-4 w-4 shrink-0 text-foreground" />
              <span>Free guest audit available.</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={onStartAudit}
              className="gap-1.5 shrink-0 hover:border-foreground/20 active:scale-[0.98] transition-all duration-[120ms]"
            >
              <span>Start free audit</span>
            </Button>
          </motion.div>
        )
      )}

      {/* Audit History section */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs font-medium text-muted-foreground">
            {reports.length} {reports.length === 1 ? 'audit' : 'audits'} in history
          </div>
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-2.5 h-3.5 w-3.5 text-muted-foreground transition-colors group-focus-within:text-foreground" />
            <input
              type="text"
              placeholder="Filter by business or website..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8.5 pr-3 py-1.5 text-xs rounded-full bg-background border border-border text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary focus:border-foreground/30 transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] shadow-2xs"
            />
          </div>
        </div>

        {/* Content list / table */}
        {isLoading ? (
          /* High-Fidelity Table Skeleton */
          <div className="p-1 rounded-2xl border border-border/80 bg-muted/20 shadow-xs">
            <div className="rounded-[calc(1rem-2px)] border border-border/50 bg-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-border bg-muted/30 text-muted-foreground font-medium">
                      <th className="py-2.5 px-4 font-medium">Business</th>
                      <th className="py-2.5 px-4 font-medium">Website</th>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Competitors found</th>
                      <th className="py-2.5 px-4 font-medium text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {[1, 2, 3].map((i) => (
                      <tr key={i} className="animate-pulse">
                        <td className="py-3 px-4">
                          <div className="h-4 w-28 bg-muted rounded" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3.5 w-32 bg-muted/60 rounded" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3.5 w-20 bg-muted/60 rounded" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-4 w-12 bg-muted rounded" />
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="h-7 w-20 bg-muted rounded ml-auto" />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        ) : reports.length === 0 ? (
          /* Clean Empty State */
          <div className="p-1.5 rounded-2xl border border-border/80 bg-muted/20 shadow-xs">
            <div className="p-10 sm:p-14 text-center rounded-[calc(1rem-2px)] border border-border/50 bg-card space-y-3">
              <div className="text-sm font-semibold text-foreground">No audits yet</div>
              <p className="text-xs text-muted-foreground max-w-sm mx-auto leading-relaxed">
                Start your first audit to discover competitors, extract product positioning, and view side-by-side matrices.
              </p>
              <div className="pt-2">
                <Button
                  onClick={onStartAudit}
                  className="group gap-2.5 h-10 px-5 rounded-full cursor-pointer shadow-sm active:scale-[0.98] transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                >
                  <span>New audit</span>
                  <span className="w-5 h-5 rounded-full bg-white/20 dark:bg-black/20 flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-105">
                    <Plus className="h-3.5 w-3.5" />
                  </span>
                </Button>
              </div>
            </div>
          </div>
        ) : (
          /* Clean Table / List of Audits with Double-Bezel */
          <div className="p-1 rounded-2xl border border-border/80 bg-muted/20 shadow-xs">
            <div className="rounded-[calc(1rem-2px)] border border-border/50 bg-card overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-border bg-muted/30 text-muted-foreground font-medium">
                    <th className="py-2.5 px-4 font-medium">Business</th>
                    <th className="py-2.5 px-4 font-medium">Website</th>
                    <th className="py-2.5 px-4 font-medium">Date</th>
                    <th className="py-2.5 px-4 font-medium">Competitors found</th>
                    <th className="py-2.5 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayReports.map((report, idx) => {
                    const competitorCount = Math.max(0, report.competitors.length - 1)
                    const shouldAnimate = !hasMountedRef.current && idx < 8 && !prefersReducedMotion
                    return (
                      <motion.tr
                        key={report.id}
                        initial={shouldAnimate ? { opacity: 0, y: 8 } : false}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: MOTION.duration.normal,
                          delay: shouldAnimate ? idx * 0.03 : 0,
                          ease: MOTION.ease
                        }}
                        onClick={() => onSelectReport(report)}
                        className="group cursor-pointer hover:bg-muted/30 transition-colors duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
                      >
                        <td className="py-3 px-4 font-medium text-foreground">
                          <div className="flex items-center gap-2">
                            <span className="group-hover:text-primary transition-colors">{report.businessName}</span>
                            {(report.runCount ?? 1) > 1 && (
                              <span className="text-[10px] text-muted-foreground">
                                · Run #{report.runCount}
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-4 text-muted-foreground font-mono text-[11px]">
                          {report.website ? (
                            <a 
                              href={report.website.startsWith("http") ? report.website : `https://${report.website}`}
                              target="_blank"
                              rel="noreferrer"
                              className="group/link hover:text-foreground transition-colors inline-flex items-center gap-1"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <span>{report.website.replace(/^https?:\/\//, "").replace(/\/$/, "")}</span>
                              <ArrowUpRight className="h-3 w-3 opacity-60 transition-transform duration-120 group-hover/link:translate-x-0.5 group-hover/link:-translate-y-0.5" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground/60">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-muted-foreground whitespace-nowrap" title={formatDateTime(report.createdAt)}>
                          {formatDate(report.createdAt)}
                        </td>
                        <td className="py-3 px-4">
                          <span className="text-foreground font-medium">
                            {competitorCount}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right">
                          <div className="flex items-center justify-end gap-2">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-7 text-xs cursor-pointer group-hover:border-foreground/30 active:scale-[0.98] transition-all duration-[120ms]"
                              onClick={(e) => {
                                e.stopPropagation()
                                onSelectReport(report)
                              }}
                            >
                              Open report
                            </Button>
                          </div>
                        </td>
                      </motion.tr>
                    )
                  })}
                  {displayReports.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-muted-foreground">
                        No audits match your search.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
        )}
      </div>

      <Footer onStartAudit={onStartAudit} />
    </div>
  )
}
