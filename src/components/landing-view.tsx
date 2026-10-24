"use client"

import { useState, useEffect } from "react"
import { motion, useReducedMotion } from "framer-motion"
import {
  Table as TableIcon,
  LayoutGrid,
  MessageSquare,
  ArrowRight,
  ShieldCheck,
  ExternalLink,
  Search,
  AlertCircle,
  CheckCircle2,
  Sparkles,
  Layers,
  Globe,
  BarChart3,
  Scale,
  Zap,
  Cpu
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { LandingConstellationWrapper } from "./landing-constellation-wrapper"
import { Footer } from "./footer"

interface LandingViewProps {
  onStartAudit: () => void
}

// Bundled static sample report (Acme Analytics)
const SAMPLE_REPORT: AuditReport = {
  id: "sample-acme-preview",
  businessName: "Acme Analytics",
  website: "acmeanalytics.io",
  description:
    "Product intelligence platform for B2B SaaS teams. Automatically extracts competitor pricing, feature matrices, and positioning shifts directly from published web footprints.",
  scale: "startup",
  schemaType: "scraped",
  createdAt: new Date().toISOString(),
  creditsUsed: 120,
  competitors: [
    {
      name: "Acme Analytics",
      domain: "acmeanalytics.io",
      isSelf: true,
      productSummary: "Automated competitor tracking and positioning matrix generator for product leaders.",
      pricing: "$79/mo starter, $249/mo growth, custom enterprise",
      keyFeatures: [
        "Live competitor website crawlers",
        "Direct positioning comparison",
        "Natural language strategy advisor",
        "Automated change alerts"
      ],
      positioning: "Continuous competitive intelligence without manual spreadsheet maintenance."
    },
    {
      name: "TrackCompete",
      domain: "trackcompete.com",
      isSelf: false,
      productSummary: "Enterprise competitive enablement workspace designed for product marketing teams.",
      pricing: "$12,000/yr minimum annual commitment (sales-led)",
      keyFeatures: [
        "Battlecard generator for sales reps",
        "CRM integration (Salesforce/HubSpot)",
        "Internal win-loss interviews"
      ],
      positioning: "Turn competitive insights into closed revenue for enterprise sales organizations."
    },
    {
      name: "MarketPulse",
      domain: "marketpulse.app",
      isSelf: false,
      productSummary: "Lightweight website monitor tracking homepage and pricing page copy changes.",
      pricing: "$29/mo flat (up to 10 competitors monitored)",
      keyFeatures: [
        "Daily DOM visual diffs",
        "Slack notification alerts",
        "Email digest reports"
      ],
      positioning: "Simple visual diffs when competitors alter their website copy.",
      thinData: true
    },
    {
      name: "SignalForge",
      domain: "signalforge.internal",
      isSelf: false,
      insufficientData: true,
      reason: "Domain dns unresolved or protected by private auth wall",
      productSummary: "Website unreachable or returned no content",
      pricing: "Not publicly listed",
      keyFeatures: [],
      positioning: "Not publicly listed"
    }
  ]
}

const STATIC_ADVISOR_QNAS = [
  {
    role: "user",
    text: "How does Acme's pricing compare to TrackCompete?"
  },
  {
    role: "advisor",
    text: "Acme Analytics offers transparent self-serve tiers starting at $79/mo and scaling to $249/mo. By contrast, TrackCompete uses a traditional enterprise sales-led motion requiring a $12,000/year minimum contract. Acme has a distinct price and procurement velocity advantage for growth-stage teams.",
    sources: [
      { title: "Acme Analytics Pricing", uri: "https://acmeanalytics.io/pricing" },
      { title: "TrackCompete Enterprise Terms", uri: "https://trackcompete.com/pricing" }
    ]
  }
]

export default function LandingView({ onStartAudit }: LandingViewProps) {
  const [activeTab, setActiveTab] = useState<"table" | "aspects" | "advisor">("table")
  const [scrollProgress, setScrollProgress] = useState(0)
  const [heroInput, setHeroInput] = useState("")
  const [hoveredChip, setHoveredChip] = useState<string | null>(null)
  const [cycleIdx, setCycleIdx] = useState(0)
  const prefersReducedMotion = useReducedMotion()

  const handleHeroSubmit = (companyName?: string) => {
    const target = (companyName || heroInput).trim()
    if (target && typeof window !== "undefined") {
      sessionStorage.setItem("competeintel:prefill-business", target)
    }
    onStartAudit()
  }

  // Top scroll progress calculation
  useEffect(() => {
    const handleScroll = () => {
      const totalScroll = document.documentElement.scrollHeight - window.innerHeight
      if (totalScroll > 0) {
        setScrollProgress(Math.min(Math.max(window.scrollY / totalScroll, 0), 1))
      }
    }
    window.addEventListener("scroll", handleScroll, { passive: true })
    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  const handleScrollToPreview = () => {
    const el = document.getElementById("preview")
    if (el) {
      const prefersReduced =
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      el.scrollIntoView({ behavior: prefersReduced ? "auto" : "smooth" })
    }
  }

  return (
    <div className="space-y-24 sm:space-y-32 pb-16 relative">
      {/* Scroll Progress Bar at the top of the viewport */}
      <div
        className="fixed top-0 left-0 right-0 h-[2px] bg-primary z-50 pointer-events-none origin-left opacity-90 transition-transform duration-75 ease-out"
        style={{ transform: `scaleX(${scrollProgress})` }}
        aria-hidden="true"
      />

      {/* 1. HERO SECTION */}
      <section className="pt-2 sm:pt-6 lg:pt-8 pb-4 sm:pb-8 lg:pb-12 w-full max-w-7xl xl:max-w-[1400px] mx-auto relative">
        {/* Subtle Ambient Radial Stage Backdrop */}
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-full max-w-6xl xl:max-w-[1300px] h-[480px] bg-[radial-gradient(ellipse_at_center,var(--primary)/0.07,transparent_70%)] pointer-events-none -z-20 blur-3xl" />
        {/* Precision Technical Grid Matrix */}
        <div className="absolute inset-0 max-w-6xl xl:max-w-[1300px] mx-auto rounded-3xl hero-tech-grid pointer-events-none -z-20" />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 xl:gap-12 items-center">
          
          {/* Left Column: Proposition & Instant Audit Bar */}
          <div className="lg:col-span-6 xl:col-span-6 text-center lg:text-left space-y-4 sm:space-y-5">
            {/* Eyebrow Pill Tag */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-medium border border-border/80 bg-muted/40 text-foreground tracking-wide shadow-2xs">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              <span>Public Web Footprints · Real-Time Intelligence</span>
            </div>

            {/* Dual-Tone High-Impact Headline */}
            <div className="space-y-3">
              <h1 className="text-3xl sm:text-4xl lg:text-[2.75rem] xl:text-[3.25rem] font-semibold tracking-tight text-foreground leading-[1.12]">
                Find your real competitors and compare them{" "}
                <span className="whitespace-nowrap font-serif-header italic text-primary">side by side</span>
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground max-w-lg xl:max-w-xl mx-auto lg:mx-0 leading-relaxed">
                Pricing, features, and positioning pulled directly from their own websites, with verifiable sources.
              </p>
            </div>

            {/* Interactive Instant Audit Input Bar */}
            <div className="max-w-md sm:max-w-lg xl:max-w-xl mx-auto lg:mx-0 w-full pt-1 space-y-3">
              <div className="p-1 sm:p-1.5 rounded-full border border-border/80 bg-muted/20 shadow-xs hover:border-foreground/30 hover:shadow-sm transition-all duration-200">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleHeroSubmit()
                  }}
                  className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-card border border-border/60 shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] focus-within:border-primary/60 focus-within:ring-2 focus-within:ring-primary/15 transition-all duration-150"
                >
                  <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                  <input
                    type="text"
                    placeholder="Business name or website..."
                    value={heroInput}
                    onChange={(e) => setHeroInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Tab" && !heroInput) {
                        e.preventDefault()
                        const samples = ["Acme Analytics", "Linear", "Supabase"]
                        const nextIdx = (cycleIdx + 1) % samples.length
                        setCycleIdx(nextIdx)
                        setHeroInput(samples[nextIdx])
                      }
                    }}
                    className="w-full bg-transparent text-xs sm:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
                  />
                  {heroInput && (
                    <button
                      type="button"
                      onClick={() => setHeroInput("")}
                      className="text-muted-foreground hover:text-foreground text-xs px-1 cursor-pointer transition-colors"
                      title="Clear"
                    >
                      ✕
                    </button>
                  )}
                  <div className="hidden sm:flex items-center gap-1 text-[10px] text-muted-foreground/60 font-mono pr-1 select-none pointer-events-none">
                    <kbd className="px-1.5 py-0.5 rounded bg-muted/80 border border-border/80 text-[10px] leading-none">↵</kbd>
                  </div>
                  <Button
                    type="submit"
                    size="sm"
                    className="group h-9 px-3.5 sm:px-4.5 text-xs font-medium gap-1.5 sm:gap-2 rounded-full cursor-pointer shadow-xs shrink-0 active:scale-[0.98] transition-all duration-[120ms]"
                  >
                    <span>Start free audit</span>
                    <span className="w-5 h-5 rounded-full bg-white/20 dark:bg-black/20 flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                      <ArrowRight className="h-3 w-3" />
                    </span>
                  </Button>
                </form>
              </div>

              {/* Quick presets & secondary jump link */}
              <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2 pt-0.5 text-xs text-muted-foreground">
                <span className="text-[11px] font-mono text-muted-foreground/75">Try:</span>
                {["Acme Analytics", "Linear", "Supabase"].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleHeroSubmit(sample)}
                    onMouseEnter={() => setHoveredChip(sample)}
                    onMouseLeave={() => setHoveredChip(null)}
                    className="px-2.5 py-0.5 rounded-full bg-muted/60 border border-border/70 hover:border-foreground/30 hover:bg-muted text-foreground text-[11px] transition-all cursor-pointer active:scale-95 shadow-2xs hover:scale-105"
                  >
                    {sample}
                  </button>
                ))}
                <span className="text-border/60 hidden sm:inline" aria-hidden="true">·</span>
                <button
                  type="button"
                  onClick={handleScrollToPreview}
                  className="text-[11px] text-muted-foreground hover:text-foreground hover:underline underline-offset-2 transition-colors cursor-pointer inline-flex items-center gap-1 hover:text-primary"
                >
                  <span>Sample report</span>
                  <span className="text-[10px]" aria-hidden="true">↓</span>
                </button>
              </div>
            </div>
          </div>

          {/* Right Column: Integrated 3D Interactive Constellation Element */}
          <div className="lg:col-span-6 xl:col-span-6 relative flex items-center justify-center w-full">
            {/* Ambient Celestial Glow Centered Directly on Constellation */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[320px] h-[320px] rounded-full bg-primary/14 blur-3xl pointer-events-none -z-10" />
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[200px] h-[200px] rounded-full bg-primary/8 blur-xl pointer-events-none -z-10" />

            {/* Three.js Constellation Canvas */}
            <div className="relative z-10 w-full flex items-center justify-center">
              <LandingConstellationWrapper
                onSelectNode={(name) => {
                  setHeroInput(name)
                  handleHeroSubmit(name)
                }}
                highlightQuery={hoveredChip || heroInput}
              />
            </div>
          </div>

        </div>
      </section>

      {/* 2. REPORT PREVIEW SECTION */}
      <section
        id="preview"
        className="space-y-4 scroll-mt-24"
      >
        <div className="text-center max-w-xl mx-auto space-y-2 mb-6">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-medium bg-muted/60 text-muted-foreground border border-border/80">
            <span>LIVE INTERACTIVE MATRIX</span>
          </div>
          <h2 className="text-xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Side-by-side positioning comparison
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Explore live extracted aspects from public pricing and product pages.
          </p>
        </div>

        {/* Preview Frame Container with Double-Bezel Architecture */}
        <div className="p-1.5 sm:p-2 rounded-[1.5rem] sm:rounded-[2rem] border border-border/80 bg-muted/20 shadow-xs transition-all duration-300 hover:border-border">
          <div className="rounded-[calc(1.5rem-4px)] sm:rounded-[calc(2rem-6px)] border border-border/60 bg-card overflow-hidden transition-all duration-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_16px_40px_-16px_rgba(0,0,0,0.06)]">
            {/* Header Bar */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-6 border-b border-border bg-muted/20">
              <div className="flex items-center gap-3">
                {/* Window dots */}
                <div className="hidden sm:flex items-center gap-1.5 mr-1" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-border/90" />
                  <span className="h-2.5 w-2.5 rounded-full bg-border/90" />
                  <span className="h-2.5 w-2.5 rounded-full bg-border/90" />
                </div>
                <span className="text-sm font-semibold text-foreground tracking-tight">
                  Acme Analytics
                </span>
                <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-muted text-muted-foreground border border-border">
                  Sample data
                </span>
              </div>

              {/* Sliding Tab Switcher */}
              <div className="relative inline-flex items-center rounded-full border border-border bg-background/80 p-0.5 text-xs shadow-2xs">
                {/* Sliding Active Indicator */}
                <div
                  className="absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-muted shadow-2xs transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                  style={{
                    width: "calc((100% - 4px) / 3)",
                    transform: `translateX(${activeTab === "table" ? "0%" : activeTab === "aspects" ? "100%" : "200%"})`
                  }}
                />
                {(
                  [
                    { id: "table", label: "Table", icon: TableIcon },
                    { id: "aspects", label: "Aspects", icon: LayoutGrid },
                    { id: "advisor", label: "Advisor", icon: MessageSquare }
                  ] as const
                ).map((tab) => {
                  const Icon = tab.icon
                  const isActive = activeTab === tab.id
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setActiveTab(tab.id)}
                      className={`relative z-10 flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] active:scale-[0.98] ${
                        isActive ? "text-foreground font-semibold" : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      <span>{tab.label}</span>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* Tab Content Container */}
            <div key={activeTab} className="animate-content-fade">
              {/* Tab Content 1: Matrix Table */}
              {activeTab === "table" && (
                <div className="overflow-x-auto p-0">
                  <table className="w-full border-collapse text-left min-w-[720px]">
                    <thead>
                      <tr className="bg-muted/30 border-b border-border">
                        <th className="p-3.5 sm:p-4 text-xs font-semibold text-muted-foreground w-[160px] border-r border-border shrink-0">
                          Aspect
                        </th>
                        {SAMPLE_REPORT.competitors.map((comp, idx) => (
                          <th
                            key={idx}
                            className={`p-3.5 sm:p-4 text-sm font-semibold border-r border-border last:border-0 min-w-[210px] w-1/4 ${
                              comp.isSelf ? "bg-primary/5 dark:bg-primary/10" : ""
                            }`}
                          >
                            <div className="space-y-1 min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-foreground font-semibold text-xs sm:text-sm">
                                  {comp.name}
                                </span>
                                {comp.isSelf && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-primary/20 text-primary border border-primary/30">
                                    Target
                                  </span>
                                )}
                                {comp.insufficientData && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">
                                    Unreachable
                                  </span>
                                )}
                                {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && (
                                  <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border">
                                    Limited data
                                  </span>
                                )}
                              </div>
                              {comp.domain && (
                                <span className="text-[11px] text-muted-foreground font-mono block truncate">
                                  {comp.domain}
                                </span>
                              )}
                            </div>
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {[
                        "Product Summary",
                        "Pricing",
                        "Key Features",
                        "Positioning"
                      ].map((aspect, aspectIdx) => (
                        <tr
                          key={aspectIdx}
                          className="border-b border-border/70 hover:bg-muted/20 transition-colors duration-[120ms] last:border-0"
                        >
                          <td className="p-3.5 sm:p-4 text-xs font-medium text-muted-foreground border-r border-border bg-muted/15 align-top">
                            {aspect}
                          </td>
                          {SAMPLE_REPORT.competitors.map((comp, compIdx) => {
                            let textVal = ""
                            let listVal: string[] | undefined = undefined

                            if (aspect === "Product Summary") textVal = comp.productSummary || ""
                            else if (aspect === "Pricing") textVal = comp.pricing || "Not publicly listed"
                            else if (aspect === "Key Features") listVal = comp.keyFeatures
                            else if (aspect === "Positioning") textVal = comp.positioning || "Not publicly listed"

                            const isUnreachable = comp.insufficientData

                            return (
                              <td
                                key={compIdx}
                                className={`p-3.5 sm:p-4 text-xs leading-relaxed border-r border-border last:border-0 align-top transition-colors duration-[120ms] ${
                                  comp.isSelf ? "bg-primary/5 dark:bg-primary/5 font-medium text-foreground" : "text-muted-foreground"
                                }`}
                              >
                                {isUnreachable ? (
                                  <span className="text-xs text-muted-foreground flex items-center gap-1.5">
                                    <AlertCircle className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                                    <span>Website unreachable</span>
                                  </span>
                                ) : listVal && listVal.length > 0 ? (
                                  <div className="space-y-1.5">
                                    {listVal.map((item, iidx) => (
                                      <div key={iidx} className="flex items-start gap-1.5 text-xs text-foreground">
                                        <span className="text-primary select-none font-bold">•</span>
                                        <span>{item}</span>
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <span className="text-foreground">{textVal}</span>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Tab Content 2: Aspects */}
              {activeTab === "aspects" && (
                <div className="p-4 sm:p-6 space-y-6">
                  {[
                    { title: "Pricing", key: "pricing" },
                    { title: "Key Features", key: "features" },
                    { title: "Positioning", key: "positioning" }
                  ].map((aspect, aspectIdx) => (
                    <div key={aspectIdx} className="space-y-3">
                      <h3 className="text-xs font-semibold text-foreground border-b border-border pb-1.5">
                        {aspect.title}
                      </h3>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {SAMPLE_REPORT.competitors.slice(0, 3).map((comp, compIdx) => (
                          <div
                            key={compIdx}
                            className="rounded-xl border border-border bg-card p-4 space-y-2.5 text-xs transition-all duration-150 hover:border-foreground/30 hover:shadow-xs"
                          >
                            <div className="flex items-center justify-between border-b border-border/50 pb-2">
                              <span className="font-semibold text-foreground">{comp.name}</span>
                              {comp.isSelf && (
                                <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-primary/20 text-primary border border-primary/30">
                                  Target
                                </span>
                              )}
                            </div>

                            {aspect.key === "pricing" && (
                              <p className="text-xs text-foreground font-mono font-medium">{comp.pricing}</p>
                            )}
                            {aspect.key === "positioning" && (
                              <p className="text-xs text-muted-foreground leading-relaxed">{comp.positioning}</p>
                            )}
                            {aspect.key === "features" && (
                              <div className="space-y-1">
                                {(comp.keyFeatures || []).map((f, fidx) => (
                                  <div key={fidx} className="flex items-start gap-1.5 text-xs text-foreground">
                                    <span className="text-primary select-none">•</span>
                                    <span>{f}</span>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Tab Content 3: Advisor */}
              {activeTab === "advisor" && (
                <div className="p-4 sm:p-6 space-y-4">
                  <div className="border border-border rounded-xl bg-card p-5 space-y-4">
                    <div className="flex items-center justify-between border-b border-border/60 pb-3">
                      <div className="flex items-center gap-2">
                        <MessageSquare className="h-4 w-4 text-primary" />
                        <span className="text-xs font-semibold text-foreground tracking-wide">
                          Strategy Advisor Interaction
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground">
                        Source-grounded analysis
                      </span>
                    </div>
                    {STATIC_ADVISOR_QNAS.map((msg, idx) => (
                      <div
                        key={idx}
                        className={`p-4 rounded-xl text-xs leading-relaxed space-y-2 transition-colors duration-150 ${
                          msg.role === "user"
                            ? "bg-muted/40 border border-border text-foreground font-medium"
                            : "bg-muted/15 border border-border text-foreground"
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-muted-foreground flex items-center gap-1.5">
                          {msg.role === "user" ? (
                            <span>You asked</span>
                          ) : (
                            <>
                              <Sparkles className="h-3 w-3 text-primary" />
                              <span>Advisor synthesis</span>
                            </>
                          )}
                        </div>
                        <p className="text-xs text-foreground leading-relaxed">{msg.text}</p>
                        {msg.sources && (
                          <div className="pt-2.5 border-t border-border/60 flex flex-wrap items-center gap-2">
                            <span className="text-[10px] text-muted-foreground font-mono">Sources cited:</span>
                            {msg.sources.map((src, sidx) => (
                              <a
                                key={sidx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="group inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border border-border bg-card text-foreground hover:bg-muted hover:border-foreground/30 transition-all duration-120 active:scale-[0.98]"
                              >
                                <span>{src.title}</span>
                                <ExternalLink className="h-2.5 w-2.5 opacity-60 transition-transform duration-120 group-hover:translate-x-0.5" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 3. HOW IT WORKS SECTION */}
      <section className="space-y-8">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-medium bg-muted/60 text-muted-foreground border border-border/80">
            <span>THREE-STEP WORKFLOW</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            How CompeteIntel works
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            From your company name to a verified competitive intelligence matrix in three simple stages.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-2">
          {[
            {
              step: "01",
              icon: Search,
              title: "Input Target Business",
              description:
                "Enter your company name or URL. Our crawlers resolve domains, discover sitemaps, and automatically detect your actual market competitors.",
              highlight: "Autonomous domain & rival discovery"
            },
            {
              step: "02",
              icon: Globe,
              title: "Extract Public Footprints",
              description:
                "Direct extraction from live pricing pages, feature tables, and product positioning copy. No outdated databases or guessed numbers.",
              highlight: "Live DOM & pricing extraction"
            },
            {
              step: "03",
              icon: TableIcon,
              title: "Generate Side-by-Side Matrix",
              description:
                "Receive an interactive comparison table, aspect breakdowns, and ask the strategy advisor questions with clickable source citations.",
              highlight: "Side-by-side table & advisor"
            }
          ].map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.step}
                className="group p-1.5 rounded-2xl border border-border/80 bg-muted/20 hover:border-foreground/30 transition-all duration-200 shadow-2xs hover:shadow-xs"
              >
                <div className="h-full p-5 rounded-[calc(1rem-2px)] bg-card border border-border/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)] space-y-3.5 text-left flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="h-8 w-8 rounded-lg bg-muted/80 border border-border flex items-center justify-center text-foreground group-hover:scale-105 transition-transform duration-150">
                        <Icon className="h-4 w-4 text-primary" />
                      </div>
                      <span className="text-xs font-mono font-semibold px-2 py-0.5 rounded-md bg-muted/80 text-muted-foreground group-hover:text-primary transition-colors duration-150 border border-border/70">
                        {item.step}
                      </span>
                    </div>
                    <h3 className="text-sm font-semibold text-foreground tracking-tight">{item.title}</h3>
                    <p className="text-xs text-muted-foreground leading-relaxed">
                      {item.description}
                    </p>
                  </div>
                  <div className="pt-2 border-t border-border/40 flex items-center gap-1.5 text-[11px] font-mono text-primary">
                    <Sparkles className="h-3 w-3" />
                    <span>{item.highlight}</span>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 4. CORE CAPABILITIES BENTO */}
      <section className="space-y-8">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-medium bg-muted/60 text-muted-foreground border border-border/80">
            <span>INTELLIGENCE CAPABILITIES</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            What CompeteIntel extracts
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Structured competitive intelligence extracted directly from live web footprints.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              icon: Scale,
              title: "Pricing Intelligence",
              description: "Self-serve vs. sales-led motions, tier thresholds, annual discounts, and hidden enterprise commitments."
            },
            {
              icon: Layers,
              title: "Feature Parity",
              description: "Side-by-side matrices comparing product capabilities, integrations, security tiers, and developer tools."
            },
            {
              icon: BarChart3,
              title: "Positioning Shifts",
              description: "Track how rivals frame their value proposition, change target buyer personas, and adjust messaging."
            },
            {
              icon: MessageSquare,
              title: "Strategy Advisor",
              description: "Ask natural language questions about competitor trade-offs and receive source-grounded strategic answers."
            }
          ].map((cap, cidx) => {
            const Icon = cap.icon
            return (
              <div
                key={cidx}
                className="p-1 rounded-xl border border-border/70 bg-muted/15 hover:border-foreground/25 transition-all duration-150"
              >
                <div className="p-4 rounded-[calc(0.75rem-2px)] bg-card border border-border/30 h-full space-y-2">
                  <div className="h-7 w-7 rounded-md bg-muted/80 border border-border flex items-center justify-center">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                  </div>
                  <h3 className="text-xs font-semibold text-foreground">{cap.title}</h3>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">{cap.description}</p>
                </div>
              </div>
            )
          })}
        </div>
      </section>

      {/* 5. HONEST DATA & INTEGRITY SECTION */}
      <section className="space-y-8">
        <div className="text-center max-w-xl mx-auto space-y-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-0.5 rounded-full text-[11px] font-mono font-medium bg-muted/60 text-muted-foreground border border-border/80">
            <span>DATA INTEGRITY & TRUST</span>
          </div>
          <h2 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
            Honest data integrity guarantee
          </h2>
          <p className="text-xs sm:text-sm text-muted-foreground">
            Complete data is shown as it is. Zero guessing, zero hallucinated estimates.
          </p>
        </div>

        <div className="max-w-3xl mx-auto grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Card 1: Honest Status Tracking */}
          <div className="p-1 rounded-xl border border-border/80 bg-muted/20 hover:border-foreground/30 transition-all duration-150">
            <div className="p-4 rounded-[calc(0.75rem-2px)] bg-card border border-border/40 h-full space-y-2.5">
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                  Limited data
                </span>
                <span className="text-[10px] font-medium px-2 py-0.5 rounded bg-muted text-muted-foreground border border-border">
                  Unreachable
                </span>
              </div>
              <h3 className="text-xs font-semibold text-foreground">Explicit Status Marking</h3>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                When a competitor site is protected behind auth or unreachable, we mark it clearly instead of guessing.
              </p>
            </div>
          </div>

          {/* Card 2: Web Sources */}
          <div className="p-1 rounded-xl border border-border/80 bg-muted/20 hover:border-foreground/30 transition-all duration-150">
            <div className="p-4 rounded-[calc(0.75rem-2px)] bg-card border border-border/40 h-full space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <CheckCircle2 className="h-4 w-4 text-primary" />
                <span>Verifiable Web Sources</span>
              </div>
              <h3 className="text-xs font-semibold text-foreground">Direct Citations</h3>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Every competitor claim, pricing tier, and feature item links to the exact URL where it was published.
              </p>
            </div>
          </div>

          {/* Card 3: General Research */}
          <div className="p-1 rounded-xl border border-border/80 bg-muted/20 hover:border-foreground/30 transition-all duration-150">
            <div className="p-4 rounded-[calc(0.75rem-2px)] bg-card border border-border/40 h-full space-y-2.5">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                <Cpu className="h-4 w-4 text-primary" />
                <span>General Research Tag</span>
              </div>
              <h3 className="text-xs font-semibold text-foreground">Transparent Context</h3>
              <p className="text-[11px] text-muted-foreground leading-relaxed">
                Broader market context is transparently designated as general research, separate from direct DOM extractions.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 6. FINAL CALL TO ACTION + FOOTER */}
      <section className="space-y-16">
        <div className="p-1.5 sm:p-2.5 rounded-[1.75rem] sm:rounded-[2.25rem] border border-border/80 bg-muted/20 max-w-3xl mx-auto shadow-xs hover:border-border transition-all duration-300">
          <div className="p-8 sm:p-14 rounded-[calc(1.75rem-4px)] sm:rounded-[calc(2.25rem-8px)] border border-border/50 bg-card text-center space-y-6 shadow-[inset_0_1px_0_rgba(255,255,255,0.08),0_20px_50px_-20px_rgba(0,0,0,0.08)]">
            <div className="inline-flex items-center gap-2 px-3.5 py-1 rounded-full text-[11px] font-medium border border-border/80 bg-muted/40 text-foreground tracking-wide">
              <span className="h-1.5 w-1.5 rounded-full bg-primary animate-pulse" />
              <span>Instant Competitive Intelligence</span>
            </div>
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-foreground">
              Run your first audit free
            </h2>
            <p className="text-xs sm:text-base text-muted-foreground max-w-md mx-auto leading-relaxed">
              No signup needed. Pricing and positioning are pulled directly from each competitor&apos;s website with verifiable sources.
            </p>
            <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-4">
              <Button
                size="lg"
                onClick={onStartAudit}
                className="group h-12 px-7 text-sm font-medium gap-3 cursor-pointer shadow-sm active:scale-[0.98] transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] rounded-full"
              >
                <span>Start free audit</span>
                <span className="w-6 h-6 rounded-full bg-white/20 dark:bg-black/20 flex items-center justify-center transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:scale-105">
                  <ArrowRight className="h-3.5 w-3.5" />
                </span>
              </Button>
            </div>
            <div className="flex items-center justify-center gap-3 text-[11px] text-muted-foreground pt-1">
              <span className="flex items-center gap-1.5">
                <ShieldCheck className="h-3.5 w-3.5 text-foreground shrink-0" />
                <span>1 free guest audit included</span>
              </span>
              <span className="text-border/60" aria-hidden="true">·</span>
              <span>Verifiable citations</span>
            </div>
          </div>
        </div>

        {/* Interactive Double-Bezel Footer */}
        <Footer onStartAudit={onStartAudit} />
      </section>
    </div>
  )
}
