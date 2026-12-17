"use client"

import React, { useEffect, useState, useCallback } from "react"
import { AuditReport } from "@/lib/mockData"
import { Button } from "@/components/ui/button"
import { ExternalLink, RefreshCw, History, AlertCircle } from "lucide-react"
import { formatDateTime } from "@/lib/utils"

interface MemoryRecord {
  id: string
  kind: "observation" | "change" | "feedback"
  title: string
  competitorName: string
  summary: string
  observedAt: string
  sourceUrls: string[]
  verificationStatus: "verified" | "partial" | "user-preference"
  pricing?: string
  features?: string[]
  positioning?: string
  rating?: "helpful" | "not_helpful"
}

export interface RecentInfluenceEntry {
  userId?: string
  workspaceKey: string
  question: string
  timestamp: string
  recalledMemories: Array<{ id: string; text: string; occurredAt?: string | null }>
  detectedChanges: Array<{ competitorName: string; category: string; summary: string }>
}

interface MemoryExplorerProps {
  reports: AuditReport[]
  user: any
}

export const RECENT_INFLUENCE_STORAGE_KEY = "competeintel:recent-memory-influence"

export function MemoryExplorer({ reports, user }: MemoryExplorerProps) {
  const workspaces = React.useMemo(
    () => Array.from(new Set(reports.map((r) => r.businessName).filter(Boolean))),
    [reports]
  )

  const [selectedWorkspace, setSelectedWorkspace] = useState<string>("")
  const [typeFilter, setTypeFilter] = useState<"all" | "observation" | "change" | "feedback">("all")
  const [competitorFilter, setCompetitorFilter] = useState<string>("all")
  const [dateRange, setDateRange] = useState<"all" | "7d" | "30d">("all")
  const [offset, setOffset] = useState(0)
  const limit = 6

  const [loading, setLoading] = useState(false)
  const [available, setAvailable] = useState(true)
  const [items, setItems] = useState<MemoryRecord[]>([])
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [competitors, setCompetitors] = useState<string[]>([])
  const [insights, setInsights] = useState<string | undefined>(undefined)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [recentInfluence, setRecentInfluence] = useState<RecentInfluenceEntry[]>([])

  useEffect(() => {
    if (!selectedWorkspace && workspaces.length > 0) {
      setSelectedWorkspace(workspaces[0])
    }
  }, [workspaces, selectedWorkspace])

  useEffect(() => {
    if (typeof window === "undefined") return
    if (!user?.id) {
      setRecentInfluence([])
      setItems([])
      setTotal(0)
      setCompetitors([])
      setInsights(undefined)
      try {
        localStorage.removeItem(RECENT_INFLUENCE_STORAGE_KEY)
      } catch {}
      return
    }
    try {
      const raw = localStorage.getItem(RECENT_INFLUENCE_STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw)
        if (Array.isArray(parsed)) {
          setRecentInfluence(
            parsed.filter((entry) => !entry.userId || entry.userId === user.id)
          )
        }
      }
    } catch {
      // Ignore malformed storage
    }
  }, [user?.id])

  const fetchMemories = useCallback(
    async (withInsights = false) => {
      if (!user || !selectedWorkspace) return
      setLoading(true)
      setErrorMsg(null)
      try {
        const params = new URLSearchParams({
          workspaceKey: selectedWorkspace,
          type: typeFilter,
          limit: String(limit),
          offset: String(offset),
        })
        if (competitorFilter !== "all") {
          params.set("competitor", competitorFilter)
        }
        if (dateRange !== "all") {
          const days = dateRange === "7d" ? 7 : 30
          const fromIso = new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()
          params.set("dateFrom", fromIso)
        }
        if (withInsights) {
          params.set("insights", "1")
        }

        const res = await fetch(`/api/hindsight/memories?${params.toString()}`)
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          throw new Error(errBody.error || "Unable to load memories")
        }
        const data = await res.json()
        setAvailable(Boolean(data.available))
        setItems(data.items || [])
        setTotal(data.total || 0)
        setHasMore(Boolean(data.hasMore))
        setCompetitors(data.competitors || [])
        if (data.insights !== undefined) {
          setInsights(data.insights)
        }
      } catch (err: any) {
        setErrorMsg(err?.message || "Failed to load memory history")
      } finally {
        setLoading(false)
      }
    },
    [user, selectedWorkspace, typeFilter, competitorFilter, dateRange, offset]
  )

  useEffect(() => {
    fetchMemories(true)
  }, [fetchMemories])

  if (!user || workspaces.length === 0) {
    return null
  }

  const workspaceInfluence = recentInfluence
    .filter((entry) => entry.workspaceKey.toLowerCase() === selectedWorkspace.toLowerCase())
    .slice(0, 3)

  return (
    <section className="space-y-3 pt-4" aria-label="Memory Explorer">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="font-serif-header text-base sm:text-lg font-semibold text-foreground flex items-center gap-2">
            <History className="h-4 w-4 text-[#D95D39]" />
            <span>Memory Explorer</span>
          </h2>
          <p className="text-xs text-muted-foreground">
            Retained competitor observations, detected changes, and feedback for {selectedWorkspace}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {workspaces.length > 1 && (
            <select
              value={selectedWorkspace}
              onChange={(e) => {
                setSelectedWorkspace(e.target.value)
                setCompetitorFilter("all")
                setOffset(0)
                setItems([])
                setTotal(0)
                setCompetitors([])
                setInsights(undefined)
                setErrorMsg(null)
              }}
              aria-label="Select workspace"
              className="h-8 px-2.5 rounded-md border border-border bg-card text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              {workspaces.map((ws) => (
                <option key={ws} value={ws}>
                  {ws}
                </option>
              ))}
            </select>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchMemories(true)}
            disabled={loading}
            className="h-8 gap-1.5 text-xs cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Double-Bezel Frame matching CompeteIntel Dashboard */}
      <div className="p-1 rounded-2xl border border-border/80 bg-muted/20">
        <div className="p-4 sm:p-5 rounded-[calc(1rem-2px)] bg-card border border-border/50 space-y-4">
          {/* Filter Controls */}
          <div className="flex flex-wrap items-center gap-2 pb-3 border-b border-border/70 text-xs">
            <div className="inline-flex items-center rounded-full border border-border bg-muted/40 p-0.5 text-[11px]">
              {(
                [
                  { id: "all", label: "All" },
                  { id: "observation", label: "Observations" },
                  { id: "change", label: "Changes" },
                  { id: "feedback", label: "Feedback" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setTypeFilter(tab.id)
                    setOffset(0)
                  }}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    typeFilter === tab.id
                      ? "bg-[#D95D39] text-[#FAF6F0] font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <select
              value={competitorFilter}
              onChange={(e) => {
                setCompetitorFilter(e.target.value)
                setOffset(0)
              }}
              aria-label="Filter by competitor"
              className="h-8 px-2.5 rounded-md border border-border bg-background text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All competitors</option>
              {competitors.map((comp) => (
                <option key={comp} value={comp}>
                  {comp}
                </option>
              ))}
            </select>

            <select
              value={dateRange}
              onChange={(e) => {
                setDateRange(e.target.value as any)
                setOffset(0)
              }}
              aria-label="Filter by date range"
              className="h-8 px-2.5 rounded-md border border-border bg-background text-foreground text-xs focus:outline-none focus:ring-1 focus:ring-ring"
            >
              <option value="all">All dates</option>
              <option value="7d">Last 7 days</option>
              <option value="30d">Last 30 days</option>
            </select>

            <span className="ml-auto text-[11px] font-mono text-muted-foreground">
              {total} {total === 1 ? "record" : "records"}
            </span>
          </div>

          {/* Historical Strategy Insights (Reflect) */}
          {insights && (
            <div className="p-3.5 rounded-xl border border-[#D95D39]/25 bg-[#D95D39]/5 space-y-1">
              <div className="text-[11px] font-mono uppercase tracking-wider text-[#D95D39]">
                Historical Strategy Insights
              </div>
              <p className="text-xs text-foreground/90 whitespace-pre-line leading-relaxed">
                {insights}
              </p>
            </div>
          )}

          {/* Recent Advisor Memory Influence */}
          {workspaceInfluence.length > 0 && (
            <div className="p-3 rounded-lg border border-border/80 bg-background/60 space-y-2">
              <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground">
                Recent Advisor Memory Influence
              </div>
              <div className="space-y-1.5">
                {workspaceInfluence.map((inf, idx) => (
                  <div key={idx} className="text-xs border-l-2 border-[#D95D39]/60 pl-2.5 space-y-0.5">
                    <div className="font-medium text-foreground truncate">
                      Q: {inf.question}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Used {inf.recalledMemories.length} recalled observation(s) and{" "}
                      {inf.detectedChanges.length} detected change(s)
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Error / Unavailable Notice */}
          {errorMsg && (
            <div className="flex items-center gap-2 p-3 rounded-md border border-destructive/25 bg-destructive/10 text-xs text-destructive">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {!available && !errorMsg && (
            <div className="p-4 text-center text-xs text-muted-foreground border border-border/60 rounded-lg bg-muted/20">
              Memory service is currently unavailable. Existing audit reports remain unaffected.
            </div>
          )}

          {/* Memory Items */}
          {available && items.length === 0 && !loading && !errorMsg && (
            <div className="p-6 text-center text-xs text-muted-foreground border border-border/60 rounded-lg bg-muted/20">
              No retained memories match these filters yet. Run an audit or rate an advisor recommendation to populate workspace memory.
            </div>
          )}

          {items.length > 0 && (
            <div className="space-y-2.5">
              {items.map((item) => (
                <div
                  key={item.id}
                  className={`p-3.5 rounded-xl border border-border bg-background/70 border-l-2 space-y-2 text-xs transition-colors hover:border-foreground/20 ${
                    item.kind === "change"
                      ? "border-l-[#D95D39]"
                      : item.kind === "observation"
                      ? "border-l-[#C89B3C]"
                      : "border-l-emerald-500"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-mono uppercase border border-border bg-muted/60 text-foreground">
                        {item.kind}
                      </span>
                      <span className="font-medium text-foreground">{item.competitorName}</span>
                      <span
                        className={`px-1.5 py-0.5 rounded text-[10px] font-mono uppercase ${
                          item.verificationStatus === "verified"
                            ? "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400"
                            : item.verificationStatus === "partial"
                            ? "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {item.verificationStatus}
                      </span>
                    </div>
                    <span
                      className="text-[11px] font-mono text-muted-foreground"
                      title={item.observedAt}
                    >
                      {formatDateTime(item.observedAt)}
                    </span>
                  </div>

                  <p className="text-xs text-foreground/90 leading-relaxed">{item.summary}</p>

                  {item.sourceUrls.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-border/50">
                      <span className="text-[10px] font-mono text-muted-foreground">Sources:</span>
                      {item.sourceUrls.map((url, uidx) => (
                        <a
                          key={uidx}
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[10px] font-mono text-muted-foreground hover:text-foreground underline underline-offset-2"
                        >
                          <ExternalLink className="h-2.5 w-2.5" />
                          <span className="truncate max-w-[220px]">{url}</span>
                        </a>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Pagination */}
          {total > limit && (
            <div className="flex items-center justify-between pt-2 border-t border-border/60 text-xs">
              <Button
                variant="outline"
                size="sm"
                disabled={offset === 0 || loading}
                onClick={() => setOffset(Math.max(0, offset - limit))}
                className="h-7 text-xs cursor-pointer"
              >
                Previous
              </Button>
              <span className="text-[11px] font-mono text-muted-foreground">
                Showing {offset + 1}–{Math.min(offset + items.length, total)} of {total}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={!hasMore || loading}
                onClick={() => setOffset(offset + limit)}
                className="h-7 text-xs cursor-pointer"
              >
                Next
              </Button>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
