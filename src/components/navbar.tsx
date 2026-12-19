"use client"

import { useEffect, useState, useRef } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import {
  Sun,
  Moon,
  LogOut,
  LogIn,
  Plus,
  LayoutDashboard,
  BarChart3,
  ChevronDown,
  ArrowRight,
  Compass,
  FileText,
} from "lucide-react"
import { useAuth } from "@/lib/authContext"
import { AuditReport } from "@/lib/mockData"
import { retrieveAdvisorReport, stashAdvisorReport } from "@/lib/advisorSession"
import { BrandLogo } from "./brand-logo"

export default function Navbar() {
  const pathname = usePathname()
  const router = useRouter()
  const [darkMode, setDarkMode] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false)
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false)
  const [isRecentAuditsOpen, setIsRecentAuditsOpen] = useState(false)
  const [recentAudits, setRecentAudits] = useState<AuditReport[]>([])
  const [currentAdvisorReport, setCurrentAdvisorReport] = useState<AuditReport | null>(null)

  const userMenuRef = useRef<HTMLDivElement>(null)
  const recentAuditsRef = useRef<HTMLDivElement>(null)

  const { user, isLoading, logout } = useAuth()

  // Initialize theme & keep in sync with documentElement.classList (e.g., footer theme toggle)
  useEffect(() => {
    const savedTheme = localStorage.getItem("theme")
    const isDark = savedTheme !== "light"

    if (isDark) {
      document.documentElement.classList.add("dark")
      setDarkMode(true)
    } else {
      document.documentElement.classList.remove("dark")
      setDarkMode(false)
    }

    const observer = new MutationObserver(() => {
      setDarkMode(document.documentElement.classList.contains("dark"))
    })
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => observer.disconnect()
  }, [])

  // Track scroll depth for subtle glass elevation
  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 24)
    }
    onScroll()
    window.addEventListener("scroll", onScroll, { passive: true })
    return () => window.removeEventListener("scroll", onScroll)
  }, [])

  // Load recent audits & active advisor context
  useEffect(() => {
    if (typeof window === "undefined") return
    const loadRecent = () => {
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

    loadRecent()
    window.addEventListener("competeintel:audits-updated", loadRecent)
    return () => window.removeEventListener("competeintel:audits-updated", loadRecent)
  }, [pathname, user?.id])

  // Escape key closes open menus; Cmd+K triggers quick audit
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setIsUserMenuOpen(false)
        setIsMobileMenuOpen(false)
        setIsRecentAuditsOpen(false)
      } else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        handleNewAuditClick()
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [pathname])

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
    const isCurrentlyDark = document.documentElement.classList.contains("dark")
    if (isCurrentlyDark) {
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

  const scrollToSection = (sectionId: string) => {
    setIsMobileMenuOpen(false)
    if (pathname === "/") {
      const el = document.getElementById(sectionId)
      if (el) {
        el.scrollIntoView({ behavior: "smooth" })
        return
      }
    }
    router.push(`/#${sectionId}`)
  }

  const isLandingVisitor = !user && recentAudits.length === 0 && pathname === "/"

  return (
    <header className="fixed top-0 pt-3 sm:pt-4 pb-2 inset-x-0 z-50 px-3 sm:px-6 bg-gradient-to-b from-background/90 via-background/50 to-transparent pointer-events-none transition-all duration-200">
      <div className="w-full max-w-7xl xl:max-w-[1400px] mx-auto pointer-events-auto">
        <div
          className={`flex items-center justify-between h-12 px-2.5 sm:px-3.5 rounded-full backdrop-blur-2xl border transition-all duration-200 gap-3 ${
            scrolled
              ? "bg-card/95 border-border shadow-lg shadow-black/15 dark:shadow-black/50"
              : "bg-card/85 border-border/80 shadow-sm shadow-black/5 dark:shadow-black/30"
          }`}
        >
          {/* Left: Brand Identity & Navigation */}
          <div className="flex items-center gap-2.5 sm:gap-4 min-w-0">
            <Link href="/" className="flex items-center gap-2 group cursor-pointer shrink-0 select-none pl-1.5">
              <BrandLogo className="h-5 w-5 text-foreground transition-transform duration-200 group-hover:scale-105" />
              <span className="font-serif-header font-semibold text-sm sm:text-base tracking-tight text-foreground transition-opacity duration-150 group-hover:opacity-85">
                CompeteIntel
              </span>
            </Link>

            {/* Contextual Breadcrumb when viewing an audit */}
            {currentAdvisorReport && (
              <div className="hidden xl:flex items-center gap-2 text-xs text-muted-foreground animate-content-fade">
                <span className="text-border">/</span>
                <Link href="/" className="hover:text-foreground transition-colors hover:underline underline-offset-2">
                  Audits
                </Link>
                <span className="text-border">/</span>
                <span className="text-foreground font-medium truncate max-w-[140px]">
                  {currentAdvisorReport.businessName}
                </span>
                <span className="text-border">/</span>
                <span className="text-[#D95D39] font-medium">Strategy advisor</span>
              </div>
            )}

            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1 text-xs text-muted-foreground">
              {!isLandingVisitor ? (
                <Link
                  href="/?view=dashboard"
                  className={`px-3 py-1.5 rounded-full transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                    pathname === "/" ? "text-foreground bg-accent/60 font-medium" : "hover:text-foreground hover:bg-accent/60"
                  }`}
                >
                  Dashboard
                </Link>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => scrollToSection("workflow")}
                    className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/60 transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
                  >
                    How it works
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection("preview")}
                    className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/60 transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
                  >
                    Sample report
                  </button>
                </>
              )}

              {/* Recent Audits Quick Dropdown */}
              {recentAudits.length > 0 && (
                <div className="relative" ref={recentAuditsRef}>
                  <button
                    type="button"
                    onClick={() => setIsRecentAuditsOpen(!isRecentAuditsOpen)}
                    className={`group px-3 py-1.5 rounded-full transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] flex items-center gap-1.5 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring ${
                      isRecentAuditsOpen ? "text-foreground bg-accent font-medium" : "hover:text-foreground hover:bg-accent/60"
                    }`}
                  >
                    <span>Audits</span>
                    <span className="text-[10px] text-muted-foreground border border-border px-1.5 py-0.2 rounded-full transition-colors group-hover:border-foreground/20">
                      {recentAudits.length}
                    </span>
                    <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${isRecentAuditsOpen ? "rotate-180" : ""}`} />
                  </button>

                  {isRecentAuditsOpen && (
                    <div className="absolute left-0 mt-2 w-64 rounded-2xl border border-border bg-card/95 backdrop-blur-xl p-1.5 space-y-0.5 z-50 shadow-xl animate-dropdown">
                      <div className="px-2.5 py-1.5 text-xs text-muted-foreground border-b border-border/70 flex items-center justify-between">
                        <span>Recent audits</span>
                        <Link href="/#audits" onClick={() => setIsRecentAuditsOpen(false)} className="hover:text-foreground hover:underline underline-offset-2 transition-colors">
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
                          className="group flex items-center justify-between p-2 rounded-xl hover:bg-accent cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] text-left"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="text-xs text-foreground block truncate group-hover:text-[#D95D39] transition-colors">
                              {rep.businessName}
                            </span>
                            <span className="text-[10px] text-muted-foreground block truncate font-mono">
                              {rep.website || "No website"}
                            </span>
                          </div>
                          <ArrowRight className="h-3 w-3 text-muted-foreground shrink-0 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </nav>
          </div>

          {/* Right Action Controls */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Quick Action: Primary Terracotta Audit CTA */}
            <button
              type="button"
              onClick={handleNewAuditClick}
              className="group hidden sm:inline-flex items-center gap-1.5 h-8 pl-3 pr-2.5 rounded-full bg-[#D95D39] text-[#FAF6F0] hover:bg-[#C24E2C] text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] shadow-xs focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#D95D39]"
            >
              <Plus className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
              <span>{isLandingVisitor ? "Start audit" : "New audit"}</span>
              <kbd className="hidden lg:inline-flex items-center h-4 px-1.5 rounded-full text-[9px] font-mono font-normal bg-black/20 text-[#FAF6F0]/90">
                ⌘K
              </kbd>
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
                    className="group flex items-center gap-2 h-8 pl-1.5 pr-2.5 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/20 transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                  >
                    <div className="h-5 w-5 rounded-full bg-[#D95D39]/15 text-[#D95D39] flex items-center justify-center text-[11px] font-semibold transition-transform duration-150 group-hover:scale-105">
                      {user.name[0]?.toUpperCase() || "U"}
                    </div>
                    <div className="hidden sm:block text-left">
                      <span className="text-xs text-foreground block leading-tight truncate max-w-[90px]">
                        {user.name}
                      </span>
                    </div>
                    <ChevronDown className={`h-3 w-3 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${isUserMenuOpen ? "rotate-180" : ""}`} />
                  </button>

                  {/* Popover Dropdown Card */}
                  {isUserMenuOpen && (
                    <div className="absolute right-0 mt-2 w-60 rounded-2xl border border-border bg-card/95 backdrop-blur-xl p-2 space-y-1.5 z-50 shadow-xl animate-dropdown">
                      {/* User details header */}
                      <div className="px-2 pb-2 border-b border-border/70">
                        <p className="text-xs font-medium text-foreground truncate">{user.name}</p>
                        <p className="text-[10px] text-muted-foreground truncate font-mono">{user.email}</p>
                      </div>

                      {/* Menu links */}
                      <div className="space-y-0.5">
                        <Link
                          href="/?view=dashboard"
                          onClick={() => setIsUserMenuOpen(false)}
                          className="group flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98]"
                        >
                          <LayoutDashboard className="h-3.5 w-3.5 text-muted-foreground transition-colors group-hover:text-foreground" />
                          <span>Dashboard</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false)
                            handleNewAuditClick()
                          }}
                          className="group w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] text-left cursor-pointer"
                        >
                          <Plus className="h-3.5 w-3.5 text-muted-foreground transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90 group-hover:text-foreground" />
                          <span>New audit</span>
                        </button>
                      </div>

                      {/* Logout button */}
                      <div className="pt-1.5 border-t border-border/70">
                        <button
                          type="button"
                          onClick={() => {
                            setIsUserMenuOpen(false)
                            logout()
                          }}
                          className="group w-full flex items-center gap-2 px-2.5 py-1.5 rounded-xl text-xs text-destructive hover:bg-destructive/10 transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] text-left cursor-pointer"
                        >
                          <LogOut className="h-3.5 w-3.5 transition-transform duration-150 group-hover:-translate-x-0.5" />
                          <span>Sign out</span>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                /* Unauthenticated Sign In CTA */
                <Link
                  href="/login"
                  prefetch={false}
                  className="group flex items-center gap-1.5 h-8 px-3.5 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/25 text-foreground text-xs font-medium transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                >
                  <LogIn className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  <span>Sign in</span>
                </Link>
              )
            )}

            {/* Dark Mode Toggle */}
            <button
              type="button"
              onClick={toggleTheme}
              className="group h-8 w-8 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/25 text-muted-foreground hover:text-foreground flex items-center justify-center transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Toggle theme"
              title={darkMode ? "Switch to light theme" : "Switch to dark theme"}
            >
              {darkMode ? (
                <Sun className="h-3.5 w-3.5 text-[#C89B3C] transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-45 group-hover:scale-110" />
              ) : (
                <Moon className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-12 group-hover:scale-110" />
              )}
            </button>

            {/* Mobile Menu Toggle Button */}
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="md:hidden relative h-8 w-8 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/25 text-muted-foreground hover:text-foreground flex items-center justify-center transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label="Toggle navigation menu"
              aria-expanded={isMobileMenuOpen}
            >
              <div className="w-3.5 h-3 flex flex-col justify-between items-center pointer-events-none">
                <span className={`block h-[1.5px] w-full bg-current rounded-full transition-transform duration-200 origin-center ${isMobileMenuOpen ? "rotate-45 translate-y-[5px]" : ""}`} />
                <span className={`block h-[1.5px] w-full bg-current rounded-full transition-opacity duration-150 ${isMobileMenuOpen ? "opacity-0" : "opacity-100"}`} />
                <span className={`block h-[1.5px] w-full bg-current rounded-full transition-transform duration-200 origin-center ${isMobileMenuOpen ? "-rotate-45 -translate-y-[5px]" : ""}`} />
              </div>
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation Card */}
        {isMobileMenuOpen && (
          <div className="md:hidden mt-2 rounded-2xl border border-border/80 bg-card/95 backdrop-blur-2xl p-4 shadow-2xl space-y-3 animate-dropdown pointer-events-auto">
            <nav className="space-y-1">
              {!isLandingVisitor ? (
                <>
                  <Link
                    href="/?view=dashboard"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] active:scale-[0.98]"
                  >
                    <LayoutDashboard className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Dashboard</span>
                  </Link>
                  <Link
                    href="/#audits"
                    onClick={() => setIsMobileMenuOpen(false)}
                    className="flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] active:scale-[0.98]"
                  >
                    <BarChart3 className="h-3.5 w-3.5 text-muted-foreground" />
                    <span>Audits</span>
                  </Link>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => scrollToSection("workflow")}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] active:scale-[0.98] text-left"
                  >
                    <Compass className="h-3.5 w-3.5 text-[#D95D39]" />
                    <span>How it works</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => scrollToSection("preview")}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs text-foreground hover:bg-accent transition-all duration-[120ms] active:scale-[0.98] text-left"
                  >
                    <FileText className="h-3.5 w-3.5 text-[#C89B3C]" />
                    <span>Sample report</span>
                  </button>
                </>
              )}
            </nav>

            <div className="pt-2 border-t border-border/70 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleNewAuditClick}
                className="group w-full flex items-center justify-center gap-2 h-9 rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] text-xs font-medium cursor-pointer transition-all duration-[120ms] active:scale-[0.98] shadow-xs"
              >
                <Plus className="h-3.5 w-3.5 transition-transform duration-200 group-hover:rotate-90" />
                <span>{isLandingVisitor ? "Start free audit" : "New audit"}</span>
              </button>

              {user ? (
                <div className="pt-1 flex items-center justify-between px-1">
                  <span className="text-xs text-foreground truncate">{user.name}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false)
                      logout()
                    }}
                    className="flex items-center gap-1.5 text-xs text-destructive px-2 py-1 rounded-full hover:bg-destructive/10 transition-colors active:scale-[0.98]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Sign out</span>
                  </button>
                </div>
              ) : (
                <Link
                  href="/login"
                  prefetch={false}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="group w-full flex items-center justify-center gap-2 h-9 rounded-full border border-border bg-card text-foreground text-xs font-medium transition-all duration-[120ms] active:scale-[0.98]"
                >
                  <LogIn className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  <span>Sign in</span>
                </Link>
              )}
            </div>
          </div>
        )}
      </div>
    </header>
  )
}
