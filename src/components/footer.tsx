"use client"

import React, { useState, useEffect } from "react"
import Link from "next/link"
import { usePathname, useRouter } from "next/navigation"
import { ArrowUp, ArrowRight, Sun, Moon } from "lucide-react"

interface FooterProps {
  onStartAudit?: () => void
}

import { BrandLogo } from "./brand-logo"
import { useAuth } from "@/lib/authContext"

export function Footer({ onStartAudit }: FooterProps) {
  const pathname = usePathname()
  const router = useRouter()
  const { user } = useAuth()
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
      <div className="p-6 sm:p-8 rounded-3xl bg-card/95 dark:bg-card/90 backdrop-blur-xl border border-border shadow-[0_20px_50px_-24px_rgba(20,17,15,0.14)] dark:shadow-[0_24px_60px_-24px_rgba(0,0,0,0.65)] space-y-6">
        {/* Top Row: Brand & Primary Actions */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-5 pb-6 border-b border-border/70">
          <div className="space-y-2">
            <Link href="/" className="inline-flex items-center gap-2 group">
              <BrandLogo className="h-5 w-5 text-foreground transition-transform duration-200 group-hover:scale-105" />
              <span className="font-serif-header font-semibold text-base text-foreground tracking-tight">
                CompeteIntel
              </span>
            </Link>
            <p className="text-xs text-muted-foreground max-w-md leading-relaxed">
              Competitive pricing, features, and positioning pulled directly from public web footprints.
            </p>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              type="button"
              onClick={handleAuditTrigger}
              className="group inline-flex items-center gap-2 h-9 px-4 rounded-full bg-[#D95D39] text-[#FAF6F0] hover:bg-[#C24E2C] text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] shadow-xs"
            >
              <span>Start audit</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
            </button>

            <button
              type="button"
              onClick={scrollToTop}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full border border-border bg-background/80 hover:bg-accent text-xs text-muted-foreground hover:text-foreground transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
              title="Scroll back to top"
            >
              <ArrowUp className="h-3.5 w-3.5" />
              <span>Top</span>
            </button>
          </div>
        </div>

        {/* Navigation & Theme Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <nav className="flex items-center gap-1.5 flex-wrap text-muted-foreground">
            <button
              type="button"
              onClick={() => scrollToSection("workflow")}
              className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/70 transition-colors cursor-pointer"
            >
              How it works
            </button>
            <button
              type="button"
              onClick={() => scrollToSection("preview")}
              className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/70 transition-colors cursor-pointer"
            >
              Sample report
            </button>
            <Link
              href="/?view=dashboard"
              className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/70 transition-colors"
            >
              Dashboard
            </Link>
            {user ? (
              <Link
                href="/?view=dashboard"
                className="px-3 py-1.5 rounded-full text-foreground/90 hover:text-foreground hover:bg-accent/70 transition-colors"
              >
                {user.name || user.email}
              </Link>
            ) : (
              <Link
                href="/login"
                prefetch={false}
                className="px-3 py-1.5 rounded-full hover:text-foreground hover:bg-accent/70 transition-colors"
              >
                Sign in
              </Link>
            )}
          </nav>

          <button
            type="button"
            onClick={toggleTheme}
            className="self-start sm:self-auto inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full border border-border bg-background/80 hover:bg-accent text-xs text-muted-foreground hover:text-foreground transition-all duration-[120ms] cursor-pointer active:scale-[0.98]"
          >
            {darkMode ? (
              <Sun className="h-3.5 w-3.5 text-[#C89B3C]" />
            ) : (
              <Moon className="h-3.5 w-3.5 text-foreground" />
            )}
            <span>{darkMode ? "Dark mode" : "Light mode"}</span>
          </button>
        </div>
      </div>
    </footer>
  )
}
