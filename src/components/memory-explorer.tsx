"use client"

import React, { useEffect, useState, useCallback } from "react"
import Link from "next/link"
import { AuditReport } from "@/lib/mockData"
import { Button } from "@/components/ui/button"
import { ExternalLink, RefreshCw, History, AlertCircle, ChevronDown, MessageSquare, ArrowRight } from "lucide-react"
import { formatDateTime } from "@/lib/utils"
import { sanitizeSourceUrlList } from "@/lib/sourceUrls"
import {
  listAdvisorConversationsForWorkspace,
  stashAdvisorReport,
} from "@/lib/advisorSession"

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
  const [allItems, setAllItems] = useState<MemoryRecord[]>([])
  const [competitors, setCompetitors] = useState<string[]>([])
  const [insights, setInsights] = useState<string | undefined>(undefined)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [recentInfluence, setRecentInfluence] = useState<RecentInfluenceEntry[]>([])
  const [syncing, setSyncing] = useState(false)
  const [competitorMenuOpen, setCompetitorMenuOpen] = useState(false)
  const [dateMenuOpen, setDateMenuOpen] = useState(false)
  const [savedConversations, setSavedConversations] = useState<
    ReturnType<typeof listAdvisorConversationsForWorkspace>
  >([])

  useEffect(() => {
    if (!selectedWorkspace && workspaces.length > 0) {
      setSelectedWorkspace(workspaces[0])
    }
  }, [workspaces, selectedWorkspace])

  useEffect(() => {
    if (typeof window === "undefined") return
    if (!user?.id) {
      setRecentInfluence([])
      setAllItems([])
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

  // Fetch all workspace memories once (fast!) + fetch reflect insights non-blocking in background
  const fetchMemories = useCallback(
    async (withInsights = false) => {
      if (!user || !selectedWorkspace) return
      setLoading(true)
      setErrorMsg(null)
      try {
        const params = new URLSearchParams({
          workspaceKey: selectedWorkspace,
          type: "all",
          limit: "50",
          offset: "0",
        })

        const res = await fetch(`/api/hindsight/memories?${params.toString()}`)
        if (!res.ok) {
          const errBody = await res.json().catch(() => ({}))
          throw new Error(errBody.error || "Unable to load memories")
        }
        const data = await res.json()
        setAvailable(Boolean(data.available))
        setAllItems(data.items || [])
        setCompetitors(data.competitors || [])
      } catch (err: any) {
        setErrorMsg(err?.message || "Failed to load memory history")
      } finally {
        setLoading(false)
      }

      if (withInsights) {
        fetch(
          `/api/hindsight/memories?workspaceKey=${encodeURIComponent(selectedWorkspace)}&type=all&limit=1&offset=0&insights=1`
        )
          .then((r) => (r.ok ? r.json() : null))
          .then((d) => {
            if (d?.insights !== undefined) setInsights(d.insights)
          })
          .catch(() => {})
      }
    },
    [user, selectedWorkspace]
  )

  useEffect(() => {
    fetchMemories(true)
  }, [fetchMemories])

  // Instant 0ms client-side filtering when switching All / Observations / Changes / Feedback or dropdowns!
  const filteredItems = React.useMemo(() => {
    const now = Date.now()
    const cutoff =
      dateRange === "7d"
        ? now - 7 * 24 * 60 * 60 * 1000
        : dateRange === "30d"
        ? now - 30 * 24 * 60 * 60 * 1000
        : 0

    return allItems.filter((item) => {
      if (typeFilter !== "all" && item.kind !== typeFilter) return false
      if (
        competitorFilter !== "all" &&
        item.competitorName.toLowerCase() !== competitorFilter.toLowerCase()
      ) {
        return false
      }
      if (cutoff > 0) {
        const ts = new Date(item.observedAt).getTime()
        if (Number.isFinite(ts) && ts < cutoff) return false
      }
      return true
    })
  }, [allItems, typeFilter, competitorFilter, dateRange])

  const total = filteredItems.length
  const items = filteredItems.slice(offset, offset + limit)
  const hasMore = offset + items.length < total

  useEffect(() => {
    if (!user?.id || !selectedWorkspace) {
      setSavedConversations([])
      return
    }
    setSavedConversations(listAdvisorConversationsForWorkspace(selectedWorkspace, user.id))
  }, [user?.id, selectedWorkspace])

  const matchingReport = React.useMemo(
    () =>
      reports.find(
        (r) =>
          r.businessName?.toLowerCase() === selectedWorkspace.toLowerCase() &&
          Array.isArray(r.competitors) &&
          r.competitors.length > 0
      ) || null,
    [reports, selectedWorkspace]
  )

  const handleSyncAuditToMemory = async () => {
    if (!matchingReport || syncing) return
    setSyncing(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/hindsight/sync", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceKey: matchingReport.businessName,
          schemaType: matchingReport.schemaType || "scraped",
          createdAt: matchingReport.createdAt,
          competitors: matchingReport.competitors,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || "Could not sync audit observations")
      }
      setTypeFilter("all")
      setOffset(0)
      await fetchMemories(true)
    } catch (err: any) {
      setErrorMsg(err?.message || "Failed to sync audit observations")
    } finally {
      setSyncing(false)
    }
  }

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
            <div className="relative inline-flex items-center">
              <select
                value={selectedWorkspace}
                onChange={(e) => {
                  setSelectedWorkspace(e.target.value)
                  setCompetitorFilter("all")
                  setOffset(0)
                  setAllItems([])
                  setCompetitors([])
                  setInsights(undefined)
                  setErrorMsg(null)
                }}
                aria-label="Select workspace"
                className="appearance-none h-8 pl-3.5 pr-8 rounded-full border border-border/80 bg-muted/30 hover:border-foreground/25 text-foreground text-xs font-medium cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60 transition-colors"
              >
                {workspaces.map((ws) => (
                  <option key={ws} value={ws} className="bg-card text-foreground">
                    {ws}
                  </option>
                ))}
              </select>
              <ChevronDown className="h-3.5 w-3.5 text-muted-foreground pointer-events-none absolute right-2.5" />
            </div>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={() => fetchMemories(true)}
            disabled={loading}
            className="h-8 gap-1.5 text-xs rounded-full border-border/80 cursor-pointer"
          >
            <RefreshCw className={`h-3 w-3 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </Button>
        </div>
      </div>

      {/* Architectural Memory Explorer Frame */}
      <div className="rounded-xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-2xs">
        {/* Filter Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-border/70 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center max-w-full overflow-x-auto rounded-lg border border-border/80 bg-muted/35 p-0.5 text-[11px]">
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
                  className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    typeFilter === tab.id
                      ? "bg-[#D95D39] text-[#FAF6F0] font-medium"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* Custom Competitor Dropdown (zero native browser arrow overlap) */}
            <div className="relative">
              <button
                type="button"
                aria-label="Filter by competitor"
                onClick={() => {
                  setCompetitorMenuOpen((p) => !p)
                  setDateMenuOpen(false)
                }}
                className="inline-flex items-center justify-between gap-2 h-8 px-3 rounded-lg border border-border/80 bg-background/70 hover:border-foreground/30 text-foreground text-[11px] font-medium cursor-pointer transition-colors"
              >
                <span className="truncate max-w-[140px]">
                  {competitorFilter === "all" ? "All competitors" : competitorFilter}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${competitorMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {competitorMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-30 min-w-[170px] max-h-56 overflow-y-auto rounded-xl border border-border bg-card shadow-xl p-1">
                  <button
                    type="button"
                    onClick={() => {
                      setCompetitorFilter("all")
                      setOffset(0)
                      setCompetitorMenuOpen(false)
                    }}
                    className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
                      competitorFilter === "all"
                        ? "bg-[#D95D39]/15 text-foreground font-medium"
                        : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                    }`}
                  >
                    All competitors
                  </button>
                  {competitors.map((comp) => (
                    <button
                      key={comp}
                      type="button"
                      onClick={() => {
                        setCompetitorFilter(comp)
                        setOffset(0)
                        setCompetitorMenuOpen(false)
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors truncate ${
                        competitorFilter === comp
                          ? "bg-[#D95D39]/15 text-foreground font-medium"
                          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      }`}
                    >
                      {comp}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Custom Date Range Dropdown */}
            <div className="relative">
              <button
                type="button"
                aria-label="Filter by date range"
                onClick={() => {
                  setDateMenuOpen((p) => !p)
                  setCompetitorMenuOpen(false)
                }}
                className="inline-flex items-center justify-between gap-2 h-8 px-3 rounded-lg border border-border/80 bg-background/70 hover:border-foreground/30 text-foreground text-[11px] font-medium cursor-pointer transition-colors"
              >
                <span>
                  {dateRange === "all"
                    ? "All dates"
                    : dateRange === "7d"
                    ? "Last 7 days"
                    : "Last 30 days"}
                </span>
                <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground transition-transform ${dateMenuOpen ? "rotate-180" : ""}`} />
              </button>
              {dateMenuOpen && (
                <div className="absolute left-0 top-full mt-1.5 z-30 min-w-[140px] rounded-xl border border-border bg-card shadow-xl p-1">
                  {(
                    [
                      { id: "all", label: "All dates" },
                      { id: "7d", label: "Last 7 days" },
                      { id: "30d", label: "Last 30 days" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setDateRange(opt.id)
                        setOffset(0)
                        setDateMenuOpen(false)
                      }}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg text-[11px] cursor-pointer transition-colors ${
                        dateRange === opt.id
                          ? "bg-[#D95D39]/15 text-foreground font-medium"
                          : "text-muted-foreground hover:bg-muted/50 hover:text-foreground"
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <span className="text-[11px] font-mono text-muted-foreground tabular-nums">
            {total} {total === 1 ? "record" : "records"}
          </span>
        </div>

          {/* Historical Strategy Insights (Reflect) — Parsed into clean bullet rows */}
          {insights && (
            <div className="p-4 rounded-xl border border-border/80 border-l-2 border-l-[#D95D39] bg-[#D95D39]/[0.03] space-y-2.5">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#D95D39]">
                Historical Strategy Insights
              </div>
              <div className="space-y-2">
                {insights
                  .split(/\n+|(?=\s*-\s+\*\*)/)
                  .map((line) => line.replace(/^\s*[-*]\s*/, "").trim())
                  .filter(Boolean)
                  .map((line, lIdx) => {
                    const boldMatch = line.match(/^\*\*([^*]+)\*\*:?\s*(.*)$/)
                    if (boldMatch) {
                      return (
                        <div key={lIdx} className="text-xs leading-relaxed text-foreground/90 flex items-start gap-2">
                          <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-[#D95D39] shrink-0" />
                          <div>
                            <span className="font-semibold text-foreground">{boldMatch[1].replace(/:$/, "")}:</span>{" "}
                            <span>{boldMatch[2]}</span>
                          </div>
                        </div>
                      )
                    }
                    return (
                      <p key={lIdx} className="text-xs text-foreground/90 leading-relaxed">
                        {line.replace(/\*\*/g, "")}
                      </p>
                    )
                  })}
              </div>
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

          {/* Previous Advisor Conversations */}
          {savedConversations.length > 0 && (
            <div className="p-3.5 rounded-xl border border-border/80 bg-background/60 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-[11px] font-mono uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <MessageSquare className="h-3.5 w-3.5 text-[#D95D39]" />
                  <span>Previous Advisor Conversations</span>
                </div>
                <span className="text-[10px] font-mono text-muted-foreground">
                  {savedConversations.length} {savedConversations.length === 1 ? "thread" : "threads"}
                </span>
              </div>
              <div className="space-y-2">
                {savedConversations.slice(0, 3).map((conv) => {
                  const lastUserMsg = [...conv.messages].reverse().find((m) => m.role === "user")
                  const lastAdvisorMsg = [...conv.messages].reverse().find((m) => m.role === "advisor")
                  const linkedReport = reports.find((r) => r.id === conv.reportId) || matchingReport
                  return (
                    <div
                      key={conv.reportId}
                      className="p-3 rounded-xl border border-border/70 bg-card/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                    >
                      <div className="space-y-1 min-w-0 flex-1">
                        <div className="font-medium text-foreground truncate">
                          {lastUserMsg?.content || `Advisor session for ${conv.businessName}`}
                        </div>
                        {lastAdvisorMsg && (
                          <p className="text-[11px] text-muted-foreground line-clamp-1">
                            {lastAdvisorMsg.content.replace(/[#*`]/g, "")}
                          </p>
                        )}
                        <div className="text-[10px] font-mono text-muted-foreground">
                          Updated {formatDateTime(conv.updatedAt)} · {conv.messages.length} messages
                        </div>
                      </div>
                      <Link
                        href={`/advisor/${conv.reportId}`}
                        onClick={() => {
                          if (linkedReport) {
                            stashAdvisorReport(linkedReport)
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-full border border-border/80 bg-muted/30 hover:border-[#D95D39]/50 hover:text-foreground text-[11px] font-medium text-foreground shrink-0 transition-colors"
                      >
                        <span>Continue chat</span>
                        <ArrowRight className="h-3 w-3" />
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {/* Memory Items */}
          {available && items.length === 0 && !loading && !errorMsg && (
            <div className="p-6 text-center text-xs text-muted-foreground border border-border/60 rounded-xl bg-muted/20 space-y-3">
              <p>
                No retained memories match these filters yet. Run an audit or rate an advisor recommendation to populate workspace memory.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {typeFilter !== "all" && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setTypeFilter("all")
                      setOffset(0)
                    }}
                    className="h-8 px-3.5 rounded-full text-xs cursor-pointer"
                  >
                    Show all memories
                  </Button>
                )}
                {matchingReport && (
                  <Button
                    size="sm"
                    isLoading={syncing}
                    onClick={handleSyncAuditToMemory}
                    className="h-8 px-4 rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] text-xs cursor-pointer"
                  >
                    Sync {matchingReport.businessName} audit to memory
                  </Button>
                )}
              </div>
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

                  {(() => {
                    const parts = item.summary.split(" · ").map((p) => p.trim()).filter(Boolean)
                    const hasStructuredParts =
                      parts.length > 1 &&
                      parts.some((p) => /^(Pricing|Features|Positioning|Team):/i.test(p))
                    if (!hasStructuredParts) {
                      return <p className="text-xs text-foreground/90 leading-relaxed">{item.summary}</p>
                    }
                    return (
                      <div className="space-y-1.5 pt-0.5">
                        {parts.map((part, pIdx) => {
                          const colonIdx = part.indexOf(":")
                          if (colonIdx === -1) {
                            return <p key={pIdx} className="text-xs text-foreground/90">{part}</p>
                          }
                          const keyLabel = part.slice(0, colonIdx).trim()
                          const valText = part.slice(colonIdx + 1).trim()
                          return (
                            <div key={pIdx} className="grid grid-cols-1 sm:grid-cols-[92px_1fr] gap-1 sm:gap-3 text-xs">
                              <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground pt-0.5">
                                {keyLabel}
                              </span>
                              <span className="text-foreground/90 leading-relaxed">{valText}</span>
                            </div>
                          )
                        })}
                      </div>
                    )
                  })()}

                  {(() => {
                    const cleanUrls = sanitizeSourceUrlList(item.sourceUrls)
                    if (cleanUrls.length === 0) return null
                    // Deduplicate identical hostnames/URLs so a single domain isn't repeated 3x
                    const seenLabels = new Set<string>()
                    const uniqueSources = cleanUrls.filter((url) => {
                      let label = url
                      try {
                        label = new URL(url).hostname.replace(/^www\./, "")
                      } catch {}
                      if (seenLabels.has(label)) return false
                      seenLabels.add(label)
                      return true
                    })
                    return (
                      <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-border/50">
                        <span className="text-[10px] font-mono text-muted-foreground mr-0.5">Sources:</span>
                        {uniqueSources.map((url, uidx) => {
                          let label = url
                          try {
                            label = new URL(url).hostname.replace(/^www\./, "")
                          } catch {}
                          return (
                            <a
                              key={uidx}
                              href={url}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={url}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-border/70 bg-muted/30 text-[10px] font-mono text-muted-foreground hover:text-foreground hover:border-[#D95D39]/50 transition-colors"
                            >
                              <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                              <span className="truncate max-w-[200px]">{label}</span>
                            </a>
                          )
                        })}
                      </div>
                    )
                  })()}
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
                className="h-7 px-3 rounded-full text-xs cursor-pointer"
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
                className="h-7 px-3 rounded-full text-xs cursor-pointer"
              >
                Next
              </Button>
            </div>
          )}
      </div>
    </section>
  )
}
