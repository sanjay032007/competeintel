"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { Cpu, ArrowUp, ArrowRight, Sun, Moon, ShieldCheck } from "lucide-react"

interface FooterProps {
  onStartAudit?: () => void
}

export function Footer({ onStartAudit }: FooterProps) {
  const pathname = usePathname()
  const router = useRouter()
  const [darkMode, setDarkMode] = useState(false)

  useEffect(() => {
    const updateTheme = () => {
      setDarkMode(document.documentElement.classList.contains("dark"))
    }
    updateTheme()

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "attributes" && mutation.attributeName === "class") {
          updateTheme()
        }
      }
    })

    observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] })
    return () => observer.disconnect()
  }, [])

  const toggleTheme = () => {
    const isCurrentlyDark = document.documentElement.classList.contains("dark")
    if (isCurrentlyDark) {
      document.documentElement.classList.remove("dark")
      localStorage.setItem("theme", "light")
      setDarkMode(false)
    } else {
      document.documentElement.classList.add("dark")
      localStorage.setItem("theme", "dark")
      setDarkMode(true)
    }
  }

  const scrollToTop = () => {
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" })
    }
  }

  const handleAuditTrigger = () => {
    if (onStartAudit) {
      onStartAudit()
    } else if (pathname === "/") {
      window.dispatchEvent(new CustomEvent("competeintel:open-wizard"))
    } else {
      router.push("/?new=1")
    }
  }

  const scrollToSection = (id: string) => {
    if (pathname === "/") {
      const el = document.getElementById(id)
      if (el) {
        el.scrollIntoView({ behavior: "smooth" })
        return
      }
    }
    router.push(`/#${id}`)
  }

  return (
    <footer className="w-full">
      <div className="p-6 sm:p-10 rounded-3xl bg-card/90 backdrop-blur-xl border border-border/80 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] shadow-lg space-y-8">
        {/* Top Row: Brand & Live Crawler Status */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-border/60">
          <div className="space-y-2.5">
            <div className="flex items-center gap-2.5 flex-wrap">
              <div className="h-7 w-7 rounded-full bg-[#D95D39]/12 border border-[#D95D39]/35 flex items-center justify-center">
                <Cpu className="h-3.5 w-3.5 text-[#D95D39]" />
              </div>
              <span className="font-serif-header font-semibold text-base text-foreground tracking-tight">
                CompeteIntel
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-mono uppercase tracking-wider bg-muted/60 text-muted-foreground border border-border/70">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>Crawlers active</span>
              </span>
            </div>
            <p className="text-xs text-muted-foreground max-w-md leading-relaxed">
              Autonomous competitive intelligence pulled directly from public web footprints. Side-by-side pricing, features, and positioning with verifiable sources.
            </p>
          </div>

          {/* Quick Interactive Actions */}
          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleAuditTrigger}
              className="group inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#D95D39] text-[#FAF6F0] hover:bg-[#C24E2C] text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] shadow-xs"
            >
              <span>Start free audit</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/25 text-xs text-muted-foreground hover:text-foreground transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
              title="Scroll back to top"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Top</span>
            </button>
          </div>
        </div>

        {/* Middle Grid: Navigation, Data Standards, Preferences */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-6 text-xs">
          {/* Column 1: Product Navigation */}
          <div className="space-y-3">
            <span className="text-[11px] font-semibold text-foreground uppercase tracking-wider font-mono">
              Product
            </span>
            <ul className="space-y-2 text-muted-foreground">
              <li>
                <button
                  type="button"
                  onClick={handleAuditTrigger}
                  className="hover:text-foreground transition-colors cursor-pointer text-left flex items-center gap-1.5 group"
                >
                  <span>Start free audit</span>
                  <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-[#D95D39]" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("workflow")}
                  className="hover:text-foreground transition-colors cursor-pointer text-left flex items-center gap-1.5 group"
                >
                  <span>How it works</span>
                  <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-[#D95D39]" />
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => scrollToSection("preview")}
                  className="hover:text-foreground transition-colors cursor-pointer text-left flex items-center gap-1.5 group"
                >
                  <span>Sample report</span>
                  <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-[#D95D39]" />
                </button>
              </li>
              <li>
                <Link href="/" className="hover:text-foreground transition-colors flex items-center gap-1.5 group">
                  <span>Audit dashboard</span>
                  <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-[#D95D39]" />
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 2: Data Standards */}
          <div className="space-y-3">
            <span className="text-[11px] font-semibold text-foreground uppercase tracking-wider font-mono">
              Honest Data
            </span>
            <ul className="space-y-2 text-muted-foreground">
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/85" />
                <span>Verifiable web sources</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#C89B3C]" />
                <span>Sparse data clearly marked</span>
              </li>
              <li className="flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39]" />
                <span>Unreachable sites marked</span>
              </li>
            </ul>
          </div>

          {/* Column 3: Preferences & Access */}
          <div className="space-y-3 col-span-2 sm:col-span-1">
            <span className="text-[11px] font-semibold text-foreground uppercase tracking-wider font-mono">
              Preferences
            </span>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full border border-border bg-card hover:bg-accent/80 hover:border-foreground/25 text-xs text-muted-foreground hover:text-foreground transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
              >
                {darkMode ? (
                  <Sun className="h-3.5 w-3.5 text-[#C89B3C]" />
                ) : (
                  <Moon className="h-3.5 w-3.5" />
                )}
                <span>Theme: {darkMode ? "Dark" : "Light"}</span>
              </button>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-[#D95D39] shrink-0" />
                <span>1 free guest audit included</span>
              </div>
              <div className="text-[11px] text-muted-foreground">
                <Link href="/login" prefetch={false} className="hover:text-foreground transition-colors underline underline-offset-2">
                  Sign in
                </Link>{" "}
                for saved workspaces &amp; unlimited audits
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar: Copyright & Keyboard Shortcut Prompt */}
        <div className="pt-6 border-t border-border/50 flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-muted-foreground">
          <div>
            <span>© {new Date().getFullYear()} CompeteIntel. Plain data from public web footprints.</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-[10px]">
              <kbd className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-muted border border-border tracking-normal">
                <span>⌘</span>
                <span>K</span>
              </kbd>
              <span>to audit</span>
            </span>
            <span className="text-border">·</span>
            <span>No signup required</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
