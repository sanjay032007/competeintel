"use client"

import { useState, useEffect, useMemo, Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import Navbar from "@/components/navbar"
import { AuditReport } from "@/lib/mockData"
import LandingView from "@/components/landing-view"
import { stashAdvisorReport, retrieveAdvisorReport } from "@/lib/advisorSession"
import { useAuth } from "@/lib/authContext"

function LazyAnalysisWizard(props: any) {
  const [Comp, setComp] = useState<any>(null)
  useEffect(() => {
    import("@/components/analysis-wizard").then((m) => setComp(() => m.default))
  }, [])
  if (!Comp) return null
  return <Comp {...props} />
}

function LazyComparisonView(props: any) {
  const [Comp, setComp] = useState<any>(null)
  useEffect(() => {
    import("@/components/comparison-view").then((m) => setComp(() => m.default))
  }, [])
  if (!Comp) return null
  return <Comp {...props} />
}

function LazyAuthModal(props: any) {
  const [Comp, setComp] = useState<any>(null)
  useEffect(() => {
    import("@/components/auth-modal").then((m) => setComp(() => m.default))
  }, [])
  if (!Comp) return null
  return <Comp {...props} />
}

function LazyDashboardView(props: any) {
  const [Comp, setComp] = useState<any>(null)
  useEffect(() => {
    import("@/components/dashboard-view").then((m) => setComp(() => m.default))
  }, [])
  if (!Comp) return null
  return <Comp {...props} />
}

interface DisplayAuditReport extends AuditReport {
  runCount?: number
}

function HomeContent() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const { user, isLoading: isAuthLoading } = useAuth()
  // Start with fresh reports state by default
  const [reports, setReports] = useState<AuditReport[]>([])
  const [credits, setCredits] = useState(15000)
  const [isWizardOpen, setIsWizardOpen] = useState(false)
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false)
  const [selectedReport, setSelectedReport] = useState<AuditReport | null>(null)
  const [searchQuery, setSearchQuery] = useState("")
  const [hasUsedFreeAudit, setHasUsedFreeAudit] = useState(false)
  const [isStorageLoaded, setIsStorageLoaded] = useState(false)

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
      const reportId = null // Handled reactively via searchParams below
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
      } catch {} finally {
        setIsStorageLoaded(true)
      }
    } else {
      setIsStorageLoaded(true)
    }
  }, [])

  // Handle a completed audit run — open report immediately without a slow RSC server round-trip
  const handleWizardComplete = (newReport: AuditReport) => {
    stashAdvisorReport(newReport)
    setReports(prev => [newReport, ...prev])
    setSelectedReport(newReport)
    setIsWizardOpen(false)
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("competeintel:audits-updated"))
      window.history.pushState(null, "", `/?report=${encodeURIComponent(newReport.id)}`)
    }
    // Persist to cross-browser cloud store in background
    fetch("/api/audits", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ report: newReport }),
    }).catch(() => {})
  }

  // Clear in-memory reports on explicit sign-out
  useEffect(() => {
    const onSignedOut = () => {
      setReports([])
      setSelectedReport(null)
    }
    window.addEventListener("competeintel:signed-out", onSignedOut)
    return () => window.removeEventListener("competeintel:signed-out", onSignedOut)
  }, [])

  // Sync authenticated user's audits across browsers (push local -> merge cloud -> cache locally)
  useEffect(() => {
    if (!user?.id || !isStorageLoaded) return
    let cancelled = false
    const syncCloudAudits = async () => {
      try {
        const res = await fetch("/api/audits", { cache: "no-store" })
        if (!res.ok) return
        const data = await res.json()
        const cloudReports: AuditReport[] = Array.isArray(data.reports) ? data.reports : []

        // Merge local + cloud by id
        const byId = new Map<string, AuditReport>()
        for (const r of [...cloudReports, ...reports]) {
          if (r?.id && r.businessName) byId.set(r.id, r)
        }
        const merged = Array.from(byId.values()).sort(
          (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
        )

        if (!cancelled) {
          merged.forEach((r) => stashAdvisorReport(r))
          setReports(merged)
          window.dispatchEvent(new CustomEvent("competeintel:audits-updated"))
        }

        // If local had audits not yet in cloud, push them up
        const cloudIds = new Set(cloudReports.map((r) => r.id))
        const unsynced = reports.filter((r) => r?.id && !cloudIds.has(r.id))
        if (unsynced.length > 0) {
          fetch("/api/audits", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ reports: unsynced }),
          }).catch(() => {})
        }
      } catch {
        // Ignore transient network failures
      }
    }
    syncCloudAudits()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, isStorageLoaded])

  // Reactively sync selectedReport when ?report=... changes via Navbar, Dashboard, or Back navigation
  useEffect(() => {
    if (typeof window === "undefined") return
    const syncReportFromUrl = async () => {
      const reportId = new URLSearchParams(window.location.search).get("report")
      if (reportId) {
        const stashed = retrieveAdvisorReport(reportId)
        if (stashed) {
          setReports(prev => prev.some(r => r.id === stashed.id) ? prev : [stashed, ...prev])
          setSelectedReport(stashed)
          return
        }
        // Fallback for shared links / fresh browsers: fetch shared report from server
        try {
          const res = await fetch(`/api/audits?reportId=${encodeURIComponent(reportId)}`)
          if (res.ok) {
            const data = await res.json()
            if (data.report) {
              stashAdvisorReport(data.report)
              setReports(prev => prev.some(r => r.id === data.report.id) ? prev : [data.report, ...prev])
              setSelectedReport(data.report)
            }
          }
        } catch {}
      } else {
        setSelectedReport(null)
      }
    }
    syncReportFromUrl()
    window.addEventListener("popstate", syncReportFromUrl)
    return () => window.removeEventListener("popstate", syncReportFromUrl)
  }, [searchParams])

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

  // Determine whether to display the Landing Page (only for logged-out visitors with 0 audit history)
  const showDashboard = searchParams.get("view") === "dashboard"

  useEffect(() => {
    if (typeof window === "undefined") return
    const oauthCode = searchParams.get("code")
    if (oauthCode) {
      window.location.replace(`/api/auth/callback${window.location.search}`)
    }
  }, [searchParams])

  const isFirstTimeVisitor = !showDashboard

  return (
    <main className="min-h-screen bg-background text-foreground pb-16">
      {/* Navigation bar */}
      <Navbar />

      <div className="w-full max-w-7xl xl:max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 xl:px-10 pt-20 sm:pt-24 space-y-8">

        {selectedReport ? (
          <LazyComparisonView
            report={selectedReport}
            onBack={() => {
              setSelectedReport(null)
              if (typeof window !== "undefined") {
                window.history.pushState(null, "", "/?view=dashboard")
              } else {
                router.push("/?view=dashboard")
              }
            }}
          />
        ) : isFirstTimeVisitor ? (
          <LandingView onStartAudit={handleStartAudit} />
        ) : (
          <LazyDashboardView
            reports={reports}
            displayReports={displayReports}
            totalCompetitorsCount={totalCompetitorsCount}
            isLoading={!isStorageLoaded}
            searchQuery={searchQuery}
            setSearchQuery={setSearchQuery}
            hasUsedFreeAudit={hasUsedFreeAudit}
            user={user}
            onStartAudit={handleStartAudit}
            onSelectReport={(report: AuditReport) => {
              stashAdvisorReport(report)
              setSelectedReport(report)
              if (typeof window !== "undefined") {
                window.history.pushState(null, "", `/?report=${encodeURIComponent(report.id)}`)
              } else {
                router.push(`/?report=${report.id}`)
              }
            }}
            onOpenAuth={() => setIsAuthModalOpen(true)}
          />
        )}
      </div>

      {/* Authentication Prompt Modal for Audits */}
      {isAuthModalOpen && (
        <LazyAuthModal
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

      {/* Analysis Wizard Modal Overlay */}
      {isWizardOpen && (
        <LazyAnalysisWizard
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
    </main>
  )
}


export default function Home() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-background" />}>
      <HomeContent />
    </Suspense>
  )
}
