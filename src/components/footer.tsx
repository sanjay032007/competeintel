"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { Cpu, ArrowUp, ArrowRight, Sun, Moon, ShieldCheck, Search, Sparkles } from "lucide-react"

interface FooterProps {
  onStartAudit?: () => void
}

export function Footer({ onStartAudit }: FooterProps) {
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
    } else {
      window.dispatchEvent(new CustomEvent("competeintel:open-wizard"))
    }
  }

  const scrollToPreview = () => {
    const el = document.getElementById("preview")
    if (el) {
      el.scrollIntoView({ behavior: "smooth" })
    }
  }

  return (
    <footer className="w-full pt-12">
      {/* Double-Bezel Nested Footer Enclosure */}
      <div className="p-1 sm:p-1.5 rounded-2xl border border-border/80 bg-muted/20 shadow-xs">
        <div className="p-6 sm:p-10 rounded-[calc(1rem-2px)] bg-card border border-border/50 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] space-y-8">
          {/* Top Row: Brand & Live Crawler Status */}
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 pb-6 border-b border-border/60">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5">
                <div className="h-7 w-7 rounded-md bg-muted/80 border border-border flex items-center justify-center shadow-2xs">
                  <Cpu className="h-4 w-4 text-foreground" />
                </div>
                <span className="font-serif-header font-semibold text-base text-foreground tracking-tight">
                  CompeteIntel
                </span>
                <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[10px] font-medium bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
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
                className="group inline-flex items-center gap-2 h-9 px-3.5 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] shadow-2xs hover:shadow-xs"
              >
                <span>New audit</span>
                <span className="w-4 h-4 rounded-md bg-white/20 dark:bg-black/20 flex items-center justify-center transition-transform duration-150 group-hover:translate-x-0.5">
                  <ArrowRight className="h-2.5 w-2.5" />
                </span>
              </button>

              <button
                type="button"
                onClick={scrollToTop}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-border bg-card hover:bg-accent/80 hover:border-foreground/20 text-xs text-muted-foreground hover:text-foreground transition-all duration-120 cursor-pointer active:scale-[0.98]"
                title="Scroll back to top"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Top</span>
              </button>
            </div>
          </div>

          {/* Middle Grid: Navigation, Honest Standards, Controls */}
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
                    <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-primary" />
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={scrollToPreview}
                    className="hover:text-foreground transition-colors cursor-pointer text-left flex items-center gap-1.5 group"
                  >
                    <span>Sample report preview</span>
                    <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-primary" />
                  </button>
                </li>
                <li>
                  <Link href="/" className="hover:text-foreground transition-colors flex items-center gap-1.5 group">
                    <span>Audit dashboard</span>
                    <ArrowRight className="h-2.5 w-2.5 opacity-0 -translate-x-1 transition-all duration-150 group-hover:opacity-100 group-hover:translate-x-0 text-primary" />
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
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80"></span>
                  <span>Verifiable web sources</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-500/80"></span>
                  <span>Sparse data clearly marked</span>
                </li>
                <li className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-500/80"></span>
                  <span>Unreachable sites marked</span>
                </li>
              </ul>
            </div>

            {/* Column 3: System & Theme Controls */}
            <div className="space-y-3 col-span-2 sm:col-span-1">
              <span className="text-[11px] font-semibold text-foreground uppercase tracking-wider font-mono">
                Preferences
              </span>
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-md border border-border bg-card hover:bg-accent/80 hover:border-foreground/20 text-xs text-muted-foreground hover:text-foreground transition-all duration-120 cursor-pointer active:scale-[0.98]"
                >
                  {darkMode ? <Sun className="h-3.5 w-3.5 text-primary" /> : <Moon className="h-3.5 w-3.5" />}
                  <span>Theme: {darkMode ? "Dark" : "Light"}</span>
                </button>
                <div className="text-[11px] text-muted-foreground flex items-center gap-1.5">
                  <ShieldCheck className="h-3.5 w-3.5 text-foreground shrink-0" />
                  <span>1 free guest audit included</span>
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
                <kbd className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-muted border border-border tracking-normal">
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
      </div>
    </footer>
  )
}
