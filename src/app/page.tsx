"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import { motion, AnimatePresence } from "framer-motion"
import Navbar from "@/components/navbar"
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import AnalysisWizard from "@/components/analysis-wizard"
import ComparisonView from "@/components/comparison-view"
import { AuditReport } from "@/lib/mockData"
import { stashAdvisorReport, retrieveAdvisorReport } from "@/lib/advisorSession"
import { Plus, History, Globe, ArrowUpRight, Search, ShieldCheck, CheckCircle2, MessageSquare, Sparkles, LogIn, AlertCircle, User } from "lucide-react"
import { formatDate, formatDateTime } from "@/lib/utils"
import { useAuth } from "@/lib/authContext"
import AuthModal from "@/components/auth-modal"

interface DisplayAuditReport extends AuditReport {
  runCount?: number
}

export default function Home() {
  const router = useRouter()
  const { user, isLoading: isAuthLoading } = useAuth()
  // Start with fresh reports state by default
  const [reports, setReports] = useState<AuditReport[]>([])
  const [credits, setCredits] = useState(15000)
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState<AuditReport | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [hasUsedFreeAudit, setHasUsedFreeAudit] = useState(false)

  // Track guest audit status for unauthenticated visitors
  useEffect(() => {
    if (user) {
      setHasUsedFreeAudit(false)
      return
    }

    const checkGuestStatus = async () => {
      try {
        const res = await fetch("/api/guest-audit/status")
        if (res.ok) {
          const data = await res.json()
          setHasUsedFreeAudit(Boolean(data.hasUsedFreeAudit))
        }
      } catch (err) {
        console.warn("Failed to check guest audit status:", err)
      }
    }

    checkGuestStatus()

    const handleGuestAuditUsed = () => {
      setHasUsedFreeAudit(true)
    }

    window.addEventListener("competeintel:guest-audit-used", handleGuestAuditUsed)
    return () => {
      window.removeEventListener("competeintel:guest-audit-used", handleGuestAuditUsed)
    }
  }, [user])

  const handleStartAudit = () => {
    if (user) {
      setIsWizardOpen(true)
    } else if (!hasUsedFreeAudit) {
      // First audit from new guest is allowed to run directly without signup!
      setIsWizardOpen(true)
    } else {
      // Free guest audit already used -> prompt signup
      setIsAuthModalOpen(true)
    }
  }

  // Handle open-wizard custom event from navbar or child components
  useEffect(() => {
    if (typeof window !== "undefined") {
      const handleOpenWizardEvent = () => {
        if (user || !hasUsedFreeAudit) {
          setIsWizardOpen(true)
        } else {
          setIsAuthModalOpen(true)
        }
      }
      window.addEventListener("competeintel:open-wizard", handleOpenWizardEvent)
      return () => {
        window.removeEventListener("competeintel:open-wizard", handleOpenWizardEvent)
      }
    }
  }, [user, hasUsedFreeAudit])

  // Check URL parameters once auth state has resolved
  useEffect(() => {
    if (isAuthLoading) return
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      if (params.get("new") === "1" || params.get("audit") === "new") {
        if (user || !hasUsedFreeAudit) {
          setIsWizardOpen(true)
        } else {
          setIsAuthModalOpen(true)
        }
      }
    }
  }, [isAuthLoading, user, hasUsedFreeAudit])

  // Check for shared report parameter or restore user audits on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search)
      const reportId = params.get("report")
      if (reportId) {
        const stashed = retrieveAdvisorReport(reportId)
        if (stashed) {
          setReports(prev => prev.some(r => r.id === stashed.id) ? prev : [stashed, ...prev])
          setSelectedReport(stashed)
          return
        }
      }

      // Restore user's authentic audits from this browser session
      try {
        const savedReports: AuditReport[] = []
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (key && key.startsWith("competeintel:advisor-report:")) {
            const savedId = key.replace("competeintel:advisor-report:", "")
            const rep = retrieveAdvisorReport(savedId)
            if (rep) savedReports.push(rep)
          }
        }
        if (savedReports.length > 0) {
          savedReports.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
          setReports(savedReports)
        }
      } catch {}
    }
  }, [])

  // Handle a completed audit run
  const handleWizardComplete = (newReport: AuditReport) => {
    stashAdvisorReport(newReport)
    setReports(prev => [newReport, ...prev])
    setSelectedReport(newReport)
    setIsWizardOpen(false)
  }

  // Count total competitors across all reports
  const totalCompetitorsCount = reports.reduce((acc, r) => acc + Math.max(0, r.competitors.length - 1), 0)

  // Filtered reports list based on search
  const filteredReports = reports.filter(
    (r) =>
      r.businessName.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.website?.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Deduplicate entries: if two audits exist for the same business name + domain created on the same day,
  // merge them into one card (taking the newest audit) and display creation time + run count indicator.
  const displayReports = useMemo(() => {
    const groups = new Map<string, AuditReport[]>()

    for (const r of filteredReports) {
      const dayKey = r.createdAt ? (r.createdAt.includes("T") ? r.createdAt.split("T")[0] : r.createdAt.slice(0, 10)) : "unknown"
      const normName = r.businessName.trim().toLowerCase()
      const normDomain = (r.website || "").trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/$/, "")
      const key = `${normName}::${normDomain}::${dayKey}`

      if (!groups.has(key)) {
        groups.set(key, [])
      }
      groups.get(key)!.push(r)
    }

    const list: DisplayAuditReport[] = []
    for (const items of groups.values()) {
      items.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      list.push({
        ...items[0],
        runCount: items.length
      })
    }

    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
  }, [filteredReports])

  return (
    <main className="min-h-screen bg-background text-foreground pb-20 transition-all duration-300 relative overflow-hidden paper-grid">
      {/* Navigation bar */}
      <Navbar />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-28 space-y-8 relative z-10">

        <AnimatePresence mode="wait">
          {/* Detail view active (Comparison view) */}
          {selectedReport ? (
            <motion.div
              key="comparison"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
            >
              <ComparisonView
                report={selectedReport}
                onBack={() => setSelectedReport(null)}
              />
            </motion.div>
          ) : (
            /* Normal Dashboard View */
            <motion.div 
              key="dashboard"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.35, ease: "easeOut" }}
              className="space-y-8"
            >
              {/* Page Header & Welcome Banner */}
              <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-6 p-8 rounded-2xl border border-border bg-card paper-shadow relative overflow-hidden">
                <div className="space-y-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-2.5 w-2.5 rounded-full bg-primary" />
                    <span className="text-[9px] font-black uppercase tracking-widest text-primary">Search Grounding Engine Active</span>
                  </div>
                  <h1 className="text-3xl lg:text-5xl font-black tracking-tight text-foreground leading-none font-serif-header">
                    Competitor <span className="ink-text-gradient">Intelligence</span> Dashboard
                  </h1>
                  <p className="text-xs text-muted-foreground leading-relaxed max-w-xl font-medium">
                    Discover grounded, real competitors using live search integration. Scrape websites instantly and generate side-by-side positioning matrices.
                  </p>
                </div>
                <Button
                  onClick={handleStartAudit}
                  className="gap-2.5 rounded-lg font-black h-12 px-6 bg-primary text-primary-foreground border-2 border-primary/25 cursor-pointer paper-button hover:bg-primary/95 text-xs uppercase tracking-wider"
                >
                  <Plus className="h-4.5 w-4.5 stroke-[2.5]" />
                  <span>New Competitor Audit</span>
                </Button>
              </div>

              {/* Metrics cards grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <Card className="bg-card border border-border paper-shadow relative group overflow-hidden">
                  <div className="absolute top-0 left-0 bottom-0 w-1 bg-primary" />
                  <CardContent className="p-6 flex items-center justify-between">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block">Audits Completed</span>
                      <h3 className="text-3xl font-black text-foreground font-serif-header">{reports.length}</h3>
                      <span className="text-[10px] text-green-600 font-bold block mt-0.5 font-semibold">100% success rate</span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-accent text-primary">
                      <History className="h-5 w-5 stroke-[2.5]" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card border border-border paper-shadow relative group overflow-hidden">
                  <div className="absolute top-0 left-0 bottom-0 w-1 bg-foreground/60" />
                  <CardContent className="p-6 flex items-center justify-between">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block">Scraped Websites</span>
                      <h3 className="text-3xl font-black text-foreground font-serif-header">{totalCompetitorsCount + reports.length}</h3>
                      <span className="text-[10px] text-muted-foreground font-bold block mt-0.5 font-semibold">Avg 4 domains per audit</span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-accent text-foreground/80">
                      <Globe className="h-5 w-5 stroke-[2.5]" />
                    </div>
                  </CardContent>
                </Card>

                <Card className="bg-card border border-border paper-shadow relative group overflow-hidden">
                  <div className="absolute top-0 left-0 bottom-0 w-1 bg-green-700" />
                  <CardContent className="p-6 flex items-center justify-between">
                    <div className="space-y-1">
                      <span className="text-[9px] font-black text-muted-foreground uppercase tracking-widest block">Grounding Quality</span>
                      <h3 className="text-3xl font-black text-foreground font-serif-header flex items-center gap-1.5 text-green-700 dark:text-primary">
                        Grounded
                      </h3>
                      <span className="text-[10px] text-muted-foreground font-bold block mt-0.5 font-semibold">Real-time search checks</span>
                    </div>
                    <div className="p-3 rounded-lg border border-border bg-accent text-green-700 dark:text-primary">
                      <ShieldCheck className="h-5 w-5 stroke-[2.5]" />
                    </div>
                  </CardContent>
                </Card>
              </div>

              {/* Conditional Onboarding Empty state or dashboard history grid */}
              {reports.length === 0 ? (
                /* Premium onboarding empty state */
                <motion.div
                  initial={{ opacity: 0, y: 15 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="max-w-3xl mx-auto p-8 rounded-2xl border border-border bg-card paper-shadow text-center space-y-8 relative overflow-hidden"
                >
                  <div className="space-y-3 max-w-lg mx-auto">
                    <div className="mx-auto w-12 h-12 rounded-xl border border-border bg-accent text-primary flex items-center justify-center shadow-sm">
                      <Search className="h-5.5 w-5.5 stroke-[2]" />
                    </div>

                    {!user && !hasUsedFreeAudit && (
                      <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-primary/10 border border-primary/20 text-primary text-[11px] font-bold">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>1 Free Guest Audit Included — No Signup Required</span>
                      </div>
                    )}

                    <h2 className="text-2xl font-black tracking-tight text-foreground font-serif-header">
                      Start Your First Competitor Audit
                    </h2>
                    <p className="text-xs text-muted-foreground leading-relaxed font-semibold max-w-md mx-auto">
                      {!user && !hasUsedFreeAudit
                        ? "Run your first competitor audit completely free with search grounding and website extraction. Sign up anytime to run more audits, preserve history, and unlock the AI Advisor."
                        : "CompeteIntel queries live search engine indexes to discover direct competitors, scrapes landing pages, and compiles positioning matrices."}
                    </p>
                  </div>

                  {/* Visual Onboarding step guide */}
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-left max-w-2xl mx-auto pt-2">
                    <div className="p-4.5 rounded-xl bg-accent/40 border border-border space-y-1.5">
                      <span className="text-[9px] font-black text-primary uppercase tracking-wider block">Step 01</span>
                      <h4 className="font-extrabold text-xs text-foreground font-serif-header">Business Profile</h4>
                      <p className="text-[10px] text-muted-foreground leading-relaxed font-semibold">Enter your brand name, domain, and a description of services.</p>
                    </div>
                    <div className="p-4.5 rounded-xl bg-accent/40 border border-border space-y-1.5">
                      <span className="text-[9px] font-black text-foreground/75 uppercase tracking-wider block">Step 02</span>
                      <h4 className="font-extrabold text-xs text-foreground font-serif-header">Grounding Search</h4>
                      <p className="text-[10px] text-muted-foreground leading-relaxed font-semibold">Gemini queries live search indexes to discover active competitors.</p>
                    </div>
                    <div className="p-4.5 rounded-xl bg-accent/40 border border-border space-y-1.5">
                      <span className="text-[9px] font-black text-green-700 dark:text-primary uppercase tracking-wider block">Step 03</span>
                      <h4 className="font-extrabold text-xs text-foreground font-serif-header">Extraction Matrix</h4>
                      <p className="text-[10px] text-muted-foreground leading-relaxed font-semibold">Our crawlers parse landing pages to generate side-by-side matrices.</p>
                    </div>
                  </div>

                  <div className="space-y-4 pt-2">
                    {!user && hasUsedFreeAudit ? (
                      <div className="space-y-3 max-w-md mx-auto">
                        <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-900 dark:text-amber-200 text-left space-y-1.5">
                          <div className="flex items-center gap-2 font-bold text-xs text-amber-600 dark:text-amber-400">
                            <AlertCircle className="h-4 w-4 shrink-0" />
                            <span>You've used your free audit. Sign up to run more.</span>
                          </div>
                          <p className="text-[11px] text-muted-foreground font-medium leading-relaxed">
                            Create a free account to run unlimited competitor audits, save your analysis history, and chat with the AI Advisor.
                          </p>
                        </div>
                        <Button
                          onClick={() => setIsAuthModalOpen(true)}
                          className="gap-2 rounded-lg font-black h-11 px-6 bg-primary text-primary-foreground border-2 border-primary/20 cursor-pointer paper-button uppercase tracking-wider text-[11px] w-full sm:w-auto"
                        >
                          <LogIn className="h-4 w-4 stroke-[2.5]" />
                          <span>Sign Up to Run More Audits</span>
                        </Button>
                      </div>
                    ) : (
                      <Button
                        onClick={handleStartAudit}
                        className="gap-2 rounded-lg font-black h-11 px-6 bg-primary text-primary-foreground border-2 border-primary/20 cursor-pointer paper-button uppercase tracking-wider text-[11px]"
                      >
                        {!user ? (
                          <>
                            <Sparkles className="h-4 w-4 stroke-[2.5]" />
                            <span>Start Free Guest Audit</span>
                          </>
                        ) : (
                          <>
                            <Plus className="h-4 w-4 stroke-[2.5]" />
                            <span>Run Competitor Audit</span>
                          </>
                        )}
                      </Button>
                    )}
                  </div>
                </motion.div>
              ) : (
                /* Dashboard Header & Search grid */
                <div id="audits" className="space-y-6 scroll-mt-24">
                  {/* Guest status alert banner when audits are loaded */}
                  {!user && (
                    hasUsedFreeAudit ? (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-4 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-900 dark:text-amber-200 gap-3">
                        <div className="flex items-center gap-2.5 text-xs font-semibold">
                          <AlertCircle className="h-4.5 w-4.5 text-amber-600 dark:text-amber-400 shrink-0" />
                          <span>You've used your free audit. Sign up to run more audits and unlock the AI Advisor.</span>
                        </div>
                        <Button
                          size="sm"
                          onClick={() => setIsAuthModalOpen(true)}
                          className="h-8 px-4 text-[10px] font-black uppercase tracking-wider bg-primary text-primary-foreground shrink-0 cursor-pointer paper-button"
                        >
                          Sign Up for Free
                        </Button>
                      </div>
                    ) : (
                      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between p-3.5 rounded-xl bg-primary/10 border border-primary/20 text-primary gap-3">
                        <div className="flex items-center gap-2 text-xs font-semibold">
                          <Sparkles className="h-4 w-4 shrink-0" />
                          <span>Guest Mode: 1 free competitor audit available without signing up.</span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setIsAuthModalOpen(true)}
                          className="h-7 px-3 text-[10px] font-black uppercase tracking-wider cursor-pointer"
                        >
                          Sign In
                        </Button>
                      </div>
                    )
                  )}

                  {/* Header bar */}
                  <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center border-b border-border pb-4 gap-4">
                    <div>
                      <h2 className="text-lg font-black tracking-tight text-foreground uppercase tracking-wider text-xs flex items-center gap-2 font-serif-header">
                        <History className="h-4.5 w-4.5 text-primary" />
                        <span>Search History</span>
                      </h2>
                      <p className="text-xs text-muted-foreground mt-0.5 font-semibold">View and open past competitor matrices</p>
                    </div>

                    <div className="relative w-full sm:w-[260px]">
                      <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                      <input
                        type="text"
                        placeholder="Search past audits..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="w-full h-9.5 pl-9.5 pr-4 rounded-lg border border-border bg-card text-xs focus:border-primary focus:ring-1 focus:ring-primary/20 outline-none transition-all font-semibold"
                      />
                    </div>
                  </div>

                  {/* SEARCH HISTORY REPORTS GRID */}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {/* Create New Project Card */}
                    <motion.div
                      whileHover={{ y: -4 }}
                      className="h-full"
                    >
                      <Card
                        onClick={handleStartAudit}
                        className="flex flex-col items-center justify-center border-dashed border-2 border-border/80 hover:border-primary/50 hover:bg-card/50 text-muted-foreground hover:text-primary transition-all cursor-pointer p-8 min-h-[280px] group rounded-xl bg-card/40 relative h-full paper-shadow"
                      >
                        <div className="p-4 rounded-xl border border-border bg-accent group-hover:bg-primary/10 group-hover:scale-105 transition-all shadow-sm relative">
                          <Plus className="h-6 w-6 text-muted-foreground group-hover:text-primary transition-colors" />
                        </div>
                        <span className="font-extrabold text-sm mt-4 text-foreground font-serif-header">New Competitor Audit</span>
                        <span className="text-xs text-muted-foreground mt-1.5 text-center max-w-[200px] leading-relaxed font-semibold">
                          Discover grounded, live competitor products, pricing, and positioning matrices.
                        </span>
                      </Card>
                    </motion.div>

                    {/* Audit Reports list */}
                    {displayReports.map((report) => {
                      const competitorCount = report.competitors.length - 1
                      return (
                        <motion.div
                          key={report.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          whileHover={{ y: -4 }}
                          className="h-full"
                        >
                          <Card
                            className="bg-card border border-border flex flex-col justify-between interactive-card group rounded-xl relative overflow-hidden h-full paper-shadow paper-shadow-hover"
                          >
                            <CardHeader className="pb-3">
                              <div className="flex justify-between items-start gap-2">
                                <span className="text-[9px] font-bold text-primary uppercase tracking-widest bg-accent border border-border px-2.5 py-0.5 rounded flex items-center gap-1.5 shadow-sm">
                                  <Globe className="h-3 w-3" />
                                  <span>{report.website}</span>
                                </span>
                                <div className="flex flex-col items-end gap-1">
                                  <span className="text-[10px] text-muted-foreground font-bold">
                                    {formatDateTime(report.createdAt)}
                                  </span>
                                  {report.runCount && report.runCount > 1 && (
                                    <span className="text-[9px] font-bold text-primary bg-primary/10 border border-primary/20 px-1.5 py-0.5 rounded">
                                      {report.runCount} runs today
                                    </span>
                                  )}
                                </div>
                              </div>
                              
                              <div className="flex items-center gap-3.5 mt-5">
                                {/* Monogram Avatar */}
                                <div className="h-10 w-10 rounded-lg border border-border bg-accent text-primary font-serif-header font-bold text-base flex items-center justify-center shrink-0 select-none shadow-sm">
                                  {report.businessName[0].toUpperCase()}
                                </div>
                                <div>
                                  <CardTitle className="font-extrabold text-base text-foreground leading-tight tracking-tight font-serif-header">
                                    {report.businessName}
                                  </CardTitle>
                                  <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-wider mt-1 flex items-center gap-1">
                                    <ShieldCheck className="h-3.5 w-3.5 text-primary" />
                                    <span>Grounded Audit</span>
                                  </span>
                                </div>
                              </div>

                              <CardDescription className="line-clamp-3 text-xs mt-3.5 leading-relaxed text-muted-foreground/90 font-semibold">
                                {report.description}
                              </CardDescription>
                            </CardHeader>
                            
                            <CardContent className="pb-3 mt-1.5">
                              <div className="p-3.5 rounded-lg bg-accent border border-border text-xs flex justify-between items-center font-semibold">
                                <span className="text-muted-foreground">Competitors Mapped</span>
                                <span className="font-extrabold text-foreground px-2 py-0.5 rounded bg-card border border-border text-[11px] shadow-sm">
                                  {competitorCount} {competitorCount === 1 ? "domain" : "domains"}
                                </span>
                              </div>
                            </CardContent>

                            <CardFooter className="pt-3 flex justify-between items-center border-t border-border bg-accent/30 rounded-b-xl mt-4">
                              <span className="text-[9px] text-green-700 dark:text-primary font-extrabold flex items-center gap-1 uppercase tracking-wider">
                                <CheckCircle2 className="h-3.5 w-3.5 text-green-700 dark:text-primary" />
                                <span>Search Grounded</span>
                              </span>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={(e) => {
                                    e.stopPropagation()
                                    stashAdvisorReport(report)
                                    router.push(`/advisor/${report.id}`)
                                  }}
                                  className="h-8.5 text-[10px] rounded-lg gap-1.5 text-primary hover:bg-primary/10 font-bold transition-all cursor-pointer px-2.5"
                                  title="Open dedicated Strategy Advisor workspace"
                                >
                                  <MessageSquare className="h-3 w-3 text-primary" />
                                  <span>Advisor</span>
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => setSelectedReport(report)}
                                  className="h-8.5 text-[11px] rounded-lg gap-1 border-border bg-card hover:bg-accent font-bold transition-all shadow-sm cursor-pointer"
                                >
                                  <span>Open Matrix</span>
                                  <ArrowUpRight className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </CardFooter>
                          </Card>
                        </motion.div>
                      )
                    })}
                    
                    {displayReports.length === 0 && (
                      <div className="col-span-full py-12 text-center text-muted-foreground bg-card rounded-xl border border-border paper-shadow">
                        <Search className="h-10 w-10 mx-auto mb-3 text-muted-foreground/30" />
                        <h4 className="text-sm font-bold font-serif-header text-foreground">No reports found matching your search</h4>
                        <p className="text-xs text-muted-foreground mt-0.5 font-semibold">Try searching for another business name or domain.</p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Authentication Prompt Modal for Audits */}
      <AnimatePresence>
        {isAuthModalOpen && (
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            onSuccess={() => {
              setIsAuthModalOpen(false)
              setIsWizardOpen(true)
            }}
            title={hasUsedFreeAudit ? "You've Used Your Free Audit" : "Sign In to Run Audit"}
            subtitle={
              hasUsedFreeAudit
                ? "You've used your free audit. Sign up to run more."
                : "Please sign in or create an account to start competitor discovery and run intelligence audits."
            }
          />
        )}
      </AnimatePresence>

      {/* Analysis Wizard Modal Overlay */}
      <AnimatePresence>
        {isWizardOpen && (
          <AnalysisWizard
            isOpen={isWizardOpen}
            onClose={() => setIsWizardOpen(false)}
            onComplete={handleWizardComplete}
            onRequireAuth={() => {
              setIsWizardOpen(false)
              setIsAuthModalOpen(true)
            }}
            credits={credits}
            setCredits={setCredits}
          />
        )}
      </AnimatePresence>
    </main>
  )
}
