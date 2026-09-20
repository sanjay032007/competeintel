"use client"

import { useEffect, useState, useRef } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Sun,
  Moon,
  Cpu,
  LogOut,
  LogIn,
  Plus,
  LayoutDashboard,
  BarChart3,
  ChevronDown,
  ShieldCheck,
  Menu,
  X,
  ArrowRight
} from "lucide-react"
import { useAuth } from "@/lib/authContext"
import { AuditReport } from "@/lib/mockData"
import { retrieveAdvisorReport, stashAdvisorReport } from "@/lib/advisorSession"

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const [darkMode, setDarkMode] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isRecentAuditsOpen, setIsRecentAuditsOpen] = useState(false)
  const [recentAudits, setRecentAudits] = useState<AuditReport[]>([])
  const [currentAdvisorReport, setCurrentAdvisorReport] = useState<AuditReport | null>(null)

  const userMenuRef = useRef<HTMLDivElement>(null)
  const recentAuditsRef = useRef<HTMLDivElement>(null)

  const { user, isLoading, logout } = useAuth()

  // Initialize theme
  useEffect(() => {
    const isDark =
      document.documentElement.classList.contains("dark") ||
      localStorage.getItem("theme") === "dark" ||
      (!("theme" in localStorage) && window.matchMedia("(prefers-color-scheme: dark)").matches)

    if (isDark) {
      document.documentElement.classList.add("dark")
      setDarkMode(true)
    } else {
      document.documentElement.classList.remove("dark")
      setDarkMode(false)
    }
  }, [])

  // Load recent audits & active advisor context
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const list: AuditReport[] = []
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i)
          if (key && key.startsWith("competeintel:advisor-report:")) {
            const id = key.replace("competeintel:advisor-report:", "")
            const r = retrieveAdvisorReport(id)
            if (r) list.push(r)
          }
        }
        list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
        setRecentAudits(list.slice(0, 5))

        // Check if on advisor page
        if (pathname.startsWith("/advisor/")) {
          const reportId = pathname.replace("/advisor/", "")
          const report = retrieveAdvisorReport(reportId)
          setCurrentAdvisorReport(report)
        } else {
          setCurrentAdvisorReport(null)
        }
      } catch {}
    }
  }, [pathname])

  // Escape key closes open menus
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsUserMenuOpen(false)
        setIsMobileMenuOpen(false)
        setIsRecentAuditsOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  // Close popovers on click outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node
      if (userMenuRef.current && !userMenuRef.current.contains(target)) {
        setIsUserMenuOpen(false)
      }
      if (recentAuditsRef.current && !recentAuditsRef.current.contains(target)) {
        setIsRecentAuditsOpen(false)
      }
    }
    document.addEventListener("mousedown", handleClickOutside)
    return () => document.removeEventListener("mousedown", handleClickOutside)
  }, [])

  // Close mobile menu on route change
  useEffect(() => {
    setIsMobileMenuOpen(false)
    setIsUserMenuOpen(false)
    setIsRecentAuditsOpen(false)
  }, [pathname])

  const toggleTheme = () => {
    if (darkMode) {
      document.documentElement.classList.remove("dark")
      localStorage.setItem("theme", "light")
      setDarkMode(false)
    } else {
      document.documentElement.classList.add("dark")
      setDarkMode(true)
      localStorage.setItem("theme", "dark")
    }
  }

  const handleNewAuditClick = () => {
    setIsMobileMenuOpen(false)
    if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("competeintel:open-wizard"))
    } else {
      router.push("/?new=1")
    }
  }

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-card/85 dark:bg-card/90 border-b border-border/70 backdrop-blur-xl shadow-sm transition-all duration-300">
      {/* Subtle top accent highlight line */}
      <div className="absolute top-0 left-0 right-0 h-[1.5px] bg-gradient-to-r from-transparent via-primary/40 to-transparent" />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-16 gap-4">
          {/* Left: Brand Identity & Breadcrumb */}
          <div className="flex items-center gap-4 sm:gap-6 min-w-0">
            <Link href="/" className="flex items-center gap-2.5 group cursor-pointer shrink-0">
              <div className="p-2 rounded-xl bg-primary text-primary-foreground border border-primary/20 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)] group-hover:scale-105 group-hover:shadow-[0_0_15px_rgba(var(--primary),0.3)] transition-all duration-300 flex items-center justify-center">
                <Cpu className="h-4 w-4" />
              </div>
              <span className="font-serif-header font-black text-lg tracking-tight text-foreground group-hover:text-primary transition-colors">
                CompeteIntel
              </span>
            </Link>

            {/* Contextual Breadcrumb when viewing an audit */}
            {currentAdvisorReport && (
              <div className="hidden xl:flex items-center gap-2 text-xs font-semibold text-muted-foreground">
                <span className="text-border">/</span>
                <Link href="/" className="hover:text-foreground transition-colors">
                  Dashboard
                </Link>
                <span className="text-border">/</span>
                <span className="text-foreground font-black truncate max-w-[140px]">
                  {currentAdvisorReport.businessName}
                </span>
                <span className="text-border">/</span>
                <span className="text-primary font-bold">Strategy Advisor</span>
              </div>
            )}

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 text-xs font-bold text-muted-foreground">
              <Link
                href="/"
                className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 ${
                  pathname === "/" ? "text-foreground bg-accent/60 font-black" : "hover:text-foreground hover:bg-accent/40"
                }`}
              >
                <LayoutDashboard className="h-3.5 w-3.5" />
                <span>Dashboard</span>
              </Link>

              {/* Recent Audits Quick Dropdown */}
              {recentAudits.length > 0 && (
                <div className="relative" ref={recentAuditsRef}>
                  <button
                    type="button"
                    onClick={() => setIsRecentAuditsOpen(!isRecentAuditsOpen)}
                    className={`px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5 cursor-pointer ${
                      isRecentAuditsOpen ? "text-foreground bg-accent/60" : "hover:text-foreground hover:bg-accent/40"
                    }`}
                  >
                    <BarChart3 className="h-3.5 w-3.5" />
                    <span>Audits</span>
                    <span className="text-[9px] font-mono font-bold bg-accent border border-border px-1 rounded">
                      {recentAudits.length}
                    </span>
                    <ChevronDown className={`h-2.5 w-2.5 transition-transform duration-200 ${isRecentAuditsOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isRecentAuditsOpen && (
                    <div className="absolute left-0 mt-2 w-72 rounded-xl border border-border bg-card shadow-2xl p-2 space-y-1 animate-fade-in paper-shadow folded-corner z-50">
                      <div className="px-2.5 py-1.5 text-[9px] font-black uppercase tracking-wider text-muted-foreground border-b border-border/80 flex items-center justify-between">
                        <span>Recent Audit Dossiers</span>
                        <Link href="/#audits" onClick={() => setIsRecentAuditsOpen(false)} className="text-primary hover:underline">
                          View all
                        </Link>
                      </div>
                      {recentAudits.map((rep) => (
                        <div
                          key={rep.id}
                          onClick={() => {
                            stashAdvisorReport(rep)
                            setIsRecentAuditsOpen(false)
                            router.push(`/?report=${rep.id}`)
                          }}
                          className="flex items-center justify-between p-2 rounded-lg hover:bg-accent cursor-pointer transition-colors text-left group"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="font-bold text-xs text-foreground block truncate group-hover:text-primary transition-colors">
                              {rep.businessName}
                            </span>
                            <span className="text-[10px] text-muted-foreground block truncate font-mono">
                              {rep.website || "No website"}
                            </span>
                          </div>
                          <ArrowRight className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-transform group-hover:translate-x-0.5 shrink-0" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            {/* Quick Action: New Audit Button */}
            <button
              type="button"
              onClick={handleNewAuditClick}
              className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 font-black text-xs uppercase tracking-wider shadow-sm border border-primary/25 cursor-pointer active:scale-[0.98] transition-all"
            >
              <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
              <span className="hidden xs:inline">New Audit</span>
              <span className="xs:hidden">Audit</span>
            </button>

            {/* User Session Area */}
            {!isLoading && (
              user ? (
                /* Authenticated User Dropdown */
                <div className="relative" ref={userMenuRef}>
                  <button
                    type="button"
                    onClick={() => setIsUserMenuOpen(!isUserMenuOpen)}
                    aria-expanded={isUserMenuOpen}
                    className="flex items-center gap-2 p-1 pl-1.5 pr-2.5 rounded-lg border border-border bg-card hover:bg-accent/70 transition-all cursor-pointer shadow-sm group"
                  >
                    <div className="h-7 w-7 rounded-md bg-primary/15 border border-primary/25 text-primary font-serif-header font-black flex items-center justify-center text-xs shadow-inner">
                      {user.name[0]?.toUpperCase() || "U"}
                    </div>
                    <div className="hidden sm:block text-left">
                      <span className="font-black text-foreground block text-[11px] leading-tight truncate max-w-[90px]">
                        {user.name}
                      </span>
                    </div>
                    <ChevronDown className={`h-3.5 w-3.5 text-muted-foreground group-hover:text-foreground transition-transform duration-200 ${isUserMenuOpen ? "rotate-180" : ""}`} />
                  </button>

                  {/* Popover Dropdown Card */}
                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-64 rounded-xl border border-border bg-card shadow-2xl p-3 space-y-3 animate-fade-in paper-shadow folded-corner z-50">
                      {/* User details header */}
                      <div className="pb-2.5 border-b border-border/80">
                        <div className="flex items-center gap-2.5">
                          <div className="h-9 w-9 rounded-lg bg-primary/10 border border-primary/20 text-primary font-serif-header font-black flex items-center justify-center text-sm">
                            {user.name[0]?.toUpperCase() || "U"}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="font-black text-xs text-foreground truncate">{user.name}</p>
                            <p className="text-[10px] text-muted-foreground truncate font-mono">{user.email}</p>
                          </div>
                        </div>
                        <div className="mt-2.5 flex items-center gap-1.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                          <ShieldCheck className="h-3 w-3 shrink-0" />
                          <span>Session Active</span>
                        </div>
                      </div>

                      {/* Menu links */}
                      <div className="space-y-1">
                        <Link
                          href="/"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold text-foreground hover:bg-accent transition-colors"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5 text-primary" />
                          <span>Dashboard Audits</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false)
                            handleNewAuditClick()
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-bold text-foreground hover:bg-accent transition-colors text-left cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-primary" />
                          <span>Launch New Audit</span>
                        </button>
                      </div>

                      {/* Logout button */}
                      <div className="pt-2 border-t border-border/80">
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false)
                            logout()
                          }}
                          className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-black text-destructive hover:bg-destructive/10 transition-colors text-left cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Sign Out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Unauthenticated Sign In CTA */
                <Link
                  href="/login"
                  className="flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-card hover:bg-accent text-foreground text-xs font-bold transition-all shadow-sm cursor-pointer"
                >
                  <LogIn className="h-3.5 w-3.5 text-primary" />
                  <span>Sign In</span>
                </Link>
              )
            )}

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="p-2 rounded-lg border border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground transition-all shadow-sm cursor-pointer active:scale-95"
              aria-label="Toggle theme"
              title={darkMode ? "Switch to Light Theme" : "Switch to Dark Theme"}
            >
              {darkMode ? (
                <Sun className="h-4 w-4 text-amber-500" />
              ) : (
                <Moon className="h-4 w-4 text-primary" />
              )}
            </button>

            {/* Mobile Menu Toggle Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden p-2 rounded-lg border border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground transition-all shadow-sm cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {isMobileMenuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer Navigation */}
      {isMobileMenuOpen && (
        <div className="md:hidden border-t border-border bg-card/95 backdrop-blur-xl px-4 py-4 space-y-3 animate-fade-in shadow-xl">
          <nav className="space-y-1">
            <Link
              href="/"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-foreground hover:bg-accent transition-colors"
            >
              <LayoutDashboard className="h-4 w-4 text-primary" />
              <span>Dashboard</span>
            </Link>
            <Link
              href="/#audits"
              onClick={() => setIsMobileMenuOpen(false)}
              className="flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-bold text-foreground hover:bg-accent transition-colors"
            >
              <BarChart3 className="h-4 w-4 text-primary" />
              <span>Audit Dossiers</span>
            </Link>
          </nav>

          <div className="pt-2 border-t border-border/80 flex flex-col gap-2">
            <button
              type="button"
              onClick={handleNewAuditClick}
              className="w-full flex items-center justify-center gap-2 h-10 rounded-lg bg-primary text-primary-foreground font-black text-xs uppercase tracking-wider shadow-sm cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Launch Competitor Audit</span>
            </button>

            {user ? (
              <div className="pt-2 flex items-center justify-between">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="h-7 w-7 rounded-md bg-primary/20 text-primary font-serif-header font-black flex items-center justify-center text-xs">
                    {user.name[0]?.toUpperCase() || "U"}
                  </div>
                  <span className="text-xs font-bold text-foreground truncate">{user.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false)
                    logout()
                  }}
                  className="flex items-center gap-1.5 text-xs font-bold text-destructive hover:bg-destructive/10 px-2 py-1 rounded transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                onClick={() => setIsMobileMenuOpen(false)}
                className="w-full flex items-center justify-center gap-2 h-10 rounded-lg border border-border bg-card text-foreground font-bold text-xs uppercase tracking-wider"
              >
                <LogIn className="h-4 w-4 text-primary" />
                <span>Sign In to Account</span>
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
