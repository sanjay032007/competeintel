"use client"

import { useState, useRef } from "react"
import dynamic from "next/dynamic"
import { motion, useReducedMotion, useScroll, useSpring, useTransform, useMotionValueEvent } from "framer-motion"
import {
  Table as TableIcon,
  LayoutGrid,
  MessageSquare,
  ArrowRight,
  ExternalLink,
  Search,
  AlertCircle,
  Sparkles,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { Footer } from "./footer"

const FullpageStory3D = dynamic(
  () => import("./fullpage-story-3d").then((mod) => mod.FullpageStory3D),
  { ssr: false }
)

interface LandingViewProps {
  onStartAudit: () => void
}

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

const ORBIT_CARDS = [
  {
    num: "01",
    tag: "Autonomous Discovery",
    title: "Uncover every real competitor in your orbit",
    copy: "CompeteIntel sweeps live web footprints to detect direct, indirect, and emerging rivals—separating reachable domains from thin or gated sites.",
  },
  {
    num: "02",
    tag: "Structured Extraction",
    title: "Pricing, features & positioning—verified at the source",
    copy: "Every tier threshold, feature claim, and positioning statement is pulled directly from published competitor pages with clickable source URLs.",
  },
  {
    num: "03",
    tag: "Zero-Hallucination Guardrails",
    title: "Honest status marking—never guessed",
    copy: "When a competitor site is unreachable or lacks public pricing, CompeteIntel flags it explicitly as Limited Data or Unreachable.",
  },
  {
    num: "04",
    tag: "Strategy Advisor",
    title: "Ask strategic questions grounded in audit proof",
    copy: "Interrogate the verified comparison matrix in natural language to uncover pricing wedges and counter-positioning moves.",
  },
]

const SCROLL_EASE = [0.22, 1, 0.36, 1] as const

export default function LandingView({ onStartAudit }: LandingViewProps) {
  const [activeTab, setActiveTab] = useState<"table" | "aspects" | "advisor">("table")
  const [globalProgress, setGlobalProgress] = useState(0)
  const [orbitProgress, setOrbitProgress] = useState(0)
  const [heroInput, setHeroInput] = useState("")
  const [cycleIdx, setCycleIdx] = useState(0)
  const prefersReducedMotion = useReducedMotion()

  const orbitStageRef = useRef<HTMLDivElement>(null)
  const dossierRef = useRef<HTMLElement>(null)
  const ctaRef = useRef<HTMLElement>(null)

  // Continuous whole-page scroll progress (0% -> 100%) with snappy spring responsiveness
  const { scrollYProgress } = useScroll()
  const smoothGlobalScroll = useSpring(scrollYProgress, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  })

  useMotionValueEvent(smoothGlobalScroll, "change", (latest) => {
    setGlobalProgress(Math.min(Math.max(latest, 0), 1))
  })

  // Circular Orbit Stage scroll progress (0..1 across the 4 orbital cards)
  const { scrollYProgress: orbitScroll } = useScroll({
    target: orbitStageRef,
    offset: ["start start", "end end"],
  })
  const smoothOrbit = useSpring(orbitScroll, {
    stiffness: 180,
    damping: 28,
    restDelta: 0.001,
  })
  useMotionValueEvent(smoothOrbit, "change", (latest) => {
    setOrbitProgress(Math.min(Math.max(latest, 0), 1))
  })

  // Scroll-scrubbed depth transforms for Interactive Dossier & Final CTA
  const { scrollYProgress: dossierScroll } = useScroll({
    target: dossierRef,
    offset: ["start end", "center center"],
  })
  const smoothDossier = useSpring(dossierScroll, { stiffness: 95, damping: 26 })
  const dossierScale = useTransform(smoothDossier, [0, 1], [0.95, 1])
  const dossierY = useTransform(smoothDossier, [0, 1], [40, 0])

  const { scrollYProgress: ctaScroll } = useScroll({
    target: ctaRef,
    offset: ["start end", "end end"],
  })
  const smoothCta = useSpring(ctaScroll, { stiffness: 95, damping: 26 })
  const ctaScale = useTransform(smoothCta, [0, 1], [0.95, 1])
  const ctaY = useTransform(smoothCta, [0, 1], [28, 0])

  const handleHeroSubmit = (companyName?: string) => {
    const target = (companyName || heroInput).trim()
    if (target && typeof window !== "undefined") {
      sessionStorage.setItem("competeintel:prefill-business", target)
    }
    onStartAudit()
  }

  return (
    <div className="relative pb-16">
      {/* Continuous Full-Page 3D Camera Flight + Synced Orbital Astrolabe */}
      <FullpageStory3D scrollProgress={globalProgress} orbitProgress={orbitProgress} />

      {/* Top Hairline Scroll Progress */}
      <div
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#D95D39] via-[#C89B3C] to-[#D95D39] z-50 pointer-events-none origin-left transition-transform duration-75 ease-out"
        style={{ transform: `scaleX(${globalProgress})` }}
        aria-hidden="true"
      />

      {/* All Page Content Scrolls Cleanly Over the 3D World */}
      <div className="relative z-10 max-w-7xl xl:max-w-[1400px] mx-auto px-4 sm:px-6">
        {/* ============================================================
            BEAT 0 — CLEAN HERO (Upper headline & input, 3D terrain below)
            ============================================================ */}
        <section className="min-h-[74vh] pt-10 sm:pt-14 pb-10 flex flex-col items-center justify-start text-center">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, ease: SCROLL_EASE }}
            className="max-w-3xl mx-auto space-y-5"
          >
            <h1 className="text-3xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-tight text-foreground leading-[1.08]">
              See the Competitive Landscape{" "}
              <span className="font-serif-header italic text-[#D95D39] font-normal">
                Before You Move
              </span>
            </h1>
            <p className="text-sm sm:text-base text-muted-foreground max-w-xl mx-auto leading-relaxed">
              Pricing, features, and positioning pulled directly from rival websites, with verifiable sources.
            </p>

            {/* Clean Matte Input Bar */}
            <div className="max-w-lg mx-auto w-full pt-2 space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  handleHeroSubmit()
                }}
                className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-card/90 backdrop-blur-md border border-border focus-within:border-[#D95D39] transition-colors shadow-xl"
              >
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <input
                  type="text"
                  placeholder="Enter domain (e.g. stripe.com)..."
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
                    className="text-muted-foreground hover:text-foreground text-xs px-1 cursor-pointer"
                    title="Clear"
                  >
                    ✕
                  </button>
                )}
                <Button
                  type="submit"
                  size="sm"
                  className="group h-9 px-5 text-xs font-medium gap-1.5 rounded-full cursor-pointer shrink-0 bg-[#D95D39] hover:bg-[#c34f2d] text-[#FAF6F0] transition-colors"
                >
                  <span>Analyze</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Button>
              </form>

              <div className="flex flex-wrap items-center justify-center gap-2 text-[11px] font-mono text-muted-foreground">
                <span className="px-2 py-0.5 rounded-full bg-background/80 backdrop-blur-sm border border-border/60">Try:</span>
                {["Acme Analytics", "Linear", "Supabase"].map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => handleHeroSubmit(sample)}
                    className="px-2.5 py-0.5 rounded-full bg-card/90 backdrop-blur-sm border border-border/80 text-foreground hover:border-[#D95D39] hover:text-[#D95D39] transition-colors cursor-pointer"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        </section>

        {/* ============================================================
            CIRCULAR ORBITAL CARD STORY STAGE (Scroll-Driven Circle Arc)
            ============================================================ */}
        <section
          ref={orbitStageRef}
          className="relative w-full h-[260vh]"
        >
          <div className="sticky top-16 h-[calc(100vh-4rem)] w-full flex items-end justify-center pb-8 sm:pb-12 overflow-hidden">
            {/* Orbiting Story Cards in the lower band so the 3D scene above is 100% unobstructed */}
            <div className="relative w-full max-w-5xl h-[300px] sm:h-[320px] flex items-center justify-center">
              {ORBIT_CARDS.map((card, idx) => {
                const activeFloat = orbitProgress * (ORBIT_CARDS.length - 1)
                const delta = idx - activeFloat

                const angleRad = delta * 0.92
                const radiusX = 430
                const radiusY = 175

                const x = Math.sin(angleRad) * radiusX
                const y = (1 - Math.cos(angleRad)) * radiusY
                const absDelta = Math.abs(delta)
                const scale = Math.max(0.72, 1 - absDelta * 0.16)
                const exitFade = orbitProgress > 0.93 ? Math.max(0, 1 - (orbitProgress - 0.93) / 0.07) : 1
                const opacity = Math.max(0, 1 - absDelta * 0.65) * exitFade
                const rotateDeg = delta * 6
                const isFocused = absDelta < 0.45

                return (
                  <div
                    key={card.num}
                    style={{
                      transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0) scale(${scale.toFixed(3)}) rotate(${rotateDeg.toFixed(2)}deg)`,
                      opacity: opacity.toFixed(3),
                      zIndex: Math.round(20 - absDelta * 5),
                    }}
                    className={`absolute w-[calc(100%-2rem)] max-w-md p-7 sm:p-8 rounded-2xl border backdrop-blur-xl transition-colors duration-200 ${
                      isFocused
                        ? "bg-card/95 border-[#D95D39]/75 shadow-[0_24px_60px_-20px_rgba(217,93,57,0.35)]"
                        : "bg-card/65 border-border/60 shadow-lg pointer-events-none"
                    }`}
                  >
                    <div className="flex items-baseline justify-between border-b border-border/70 pb-3 mb-4">
                      <div className="flex items-baseline gap-3">
                        <span className="font-serif-header italic text-3xl text-[#C89B3C]">
                          {card.num}
                        </span>
                        <span className="text-[11px] font-mono uppercase tracking-widest text-[#D95D39]">
                          {card.tag}
                        </span>
                      </div>
                      <span className="text-[10px] font-mono text-muted-foreground whitespace-nowrap shrink-0">
                        {card.num} / 04
                      </span>
                    </div>
                    <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground leading-tight mb-3">
                      {card.title}
                    </h2>
                    <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                      {card.copy}
                    </p>
                  </div>
                )
              })}
            </div>
          </div>
        </section>

        {/* ============================================================
            BEAT 3 — INTERACTIVE PRODUCT CHRONICLE (Live Dossier & Advisor)
            ============================================================ */}
        <motion.section
          ref={dossierRef}
          id="preview"
          style={prefersReducedMotion ? undefined : { scale: dossierScale, y: dossierY }}
          className="py-16 sm:py-24 scroll-mt-20"
        >
          <div className="rounded-3xl bg-[#F5EFE6] text-[#14110F] p-6 sm:p-10 border border-[#DDD4C6] shadow-[0_30px_80px_-24px_rgba(0,0,0,0.65)] space-y-6">
            {/* Editorial Dossier Header */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-[#DDD4C6] pb-6">
              <div className="space-y-1.5">
                <span className="text-[11px] font-mono uppercase tracking-widest text-[#D95D39]">
                  03 — Live Interactive Dossier
                </span>
                <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight text-[#14110F]">
                  Compare rivals{" "}
                  <span className="font-serif-header italic font-normal text-[#D95D39]">
                    side by side
                  </span>
                </h2>
              </div>
              <p className="text-xs sm:text-sm text-[#6E655D] max-w-md leading-relaxed">
                Explore the extracted comparison matrix, aspect breakdowns, and source-grounded Strategy Advisor.
              </p>
            </div>

            {/* Clean Architectural Table Container */}
            <div className="rounded-2xl border border-[#DDD4C6] bg-[#FCF9F4] overflow-hidden">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 sm:px-6 border-b border-[#DDD4C6] bg-[#F6F2EB]">
                <div className="flex items-baseline gap-3">
                  <span className="text-sm font-semibold text-[#14110F] tracking-tight">
                    Acme Analytics
                  </span>
                  <span className="text-[11px] font-mono text-[#6E655D]">
                    acmeanalytics.io · 4 entities audited
                  </span>
                </div>

                {/* Sliding Tab Switcher (Equal 3-column grid so pill aligns 100% on mobile & desktop) */}
                <div className="relative grid grid-cols-3 items-center rounded-full border border-[#DDD4C6] bg-[#FCF9F4] p-0.5 text-xs w-full sm:w-auto">
                  <div
                    className="absolute top-0.5 bottom-0.5 left-0.5 rounded-full bg-[#14110F] transition-transform duration-[180ms] ease-[cubic-bezier(0.22,1,0.36,1)] pointer-events-none"
                    style={{
                      width: "calc((100% - 4px) / 3)",
                      transform: `translateX(${activeTab === "table" ? "0%" : activeTab === "aspects" ? "100%" : "200%"})`
                    }}
                  />
                  {(
                    [
                      { id: "table", label: "Matrix", icon: TableIcon },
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
                        className={`relative z-10 inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-4 py-1.5 rounded-full text-xs font-medium cursor-pointer transition-colors duration-[120ms] whitespace-nowrap ${
                          isActive ? "text-[#FCF9F4] font-semibold" : "text-[#6E655D] hover:text-[#14110F]"
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        <span>{tab.label}</span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div key={activeTab} className="animate-content-fade">
                {activeTab === "table" && (
                  <div className="overflow-x-auto p-0">
                    <table className="w-full border-collapse text-left min-w-[720px]">
                      <thead>
                        <tr className="bg-[#F6F2EB] border-b border-[#DDD4C6]">
                          <th className="p-4 text-xs font-semibold text-[#6E655D] w-[160px] border-r border-[#DDD4C6] shrink-0">
                            Dimension
                          </th>
                          {SAMPLE_REPORT.competitors.map((comp, idx) => (
                            <th
                              key={idx}
                              className={`p-4 text-sm font-semibold border-r border-[#DDD4C6] last:border-0 min-w-[210px] w-1/4 ${
                                comp.isSelf ? "bg-[#D95D39]/8" : ""
                              }`}
                            >
                              <div className="space-y-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <span className="text-[#14110F] font-semibold text-xs sm:text-sm">
                                    {comp.name}
                                  </span>
                                  {comp.isSelf && (
                                    <span className="text-[10px] font-mono uppercase text-[#D95D39]">
                                      Target
                                    </span>
                                  )}
                                  {comp.insufficientData && (
                                    <span className="text-[10px] font-mono uppercase text-[#6E655D]">
                                      Unreachable
                                    </span>
                                  )}
                                  {!comp.isSelf && !comp.insufficientData && isCompetitorThinData(comp) && (
                                    <span className="text-[10px] font-mono uppercase text-[#8A661B]">
                                      Limited data
                                    </span>
                                  )}
                                </div>
                                {comp.domain && (
                                  <span className="text-[11px] text-[#6E655D] font-mono block truncate">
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
                            className="border-b border-[#DDD4C6]/80 hover:bg-[#F6F2EB]/60 transition-colors duration-[120ms] last:border-0"
                          >
                            <td className="p-4 text-xs font-medium text-[#6E655D] border-r border-[#DDD4C6] bg-[#F6F2EB]/50 align-top">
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
                                  className={`p-4 text-xs leading-relaxed border-r border-[#DDD4C6] last:border-0 align-top ${
                                    comp.isSelf ? "bg-[#D95D39]/5 font-medium text-[#14110F]" : "text-[#4B443E]"
                                  }`}
                                >
                                  {isUnreachable ? (
                                    <span className="text-xs text-[#6E655D] flex items-center gap-1.5">
                                      <AlertCircle className="h-3.5 w-3.5 text-[#6E655D] shrink-0" />
                                      <span>Website unreachable</span>
                                    </span>
                                  ) : listVal && listVal.length > 0 ? (
                                    <div className="space-y-1.5">
                                      {listVal.map((item, iidx) => (
                                        <div key={iidx} className="flex items-start gap-1.5 text-xs text-[#14110F]">
                                          <span className="text-[#D95D39] select-none font-bold">•</span>
                                          <span>{item}</span>
                                        </div>
                                      ))}
                                    </div>
                                  ) : (
                                    <span className="text-[#14110F]">{textVal}</span>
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

                {activeTab === "aspects" && (
                  <div className="p-5 sm:p-6 space-y-6">
                    {[
                      { title: "Pricing", key: "pricing" },
                      { title: "Key Features", key: "features" },
                      { title: "Positioning", key: "positioning" }
                    ].map((aspect, aspectIdx) => (
                      <div key={aspectIdx} className="space-y-3">
                        <h3 className="text-xs font-semibold text-[#14110F] border-b border-[#DDD4C6] pb-1.5">
                          {aspect.title}
                        </h3>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          {SAMPLE_REPORT.competitors.slice(0, 3).map((comp, compIdx) => (
                            <div
                              key={compIdx}
                              className="rounded-xl border border-[#DDD4C6] bg-[#F6F2EB] p-4 space-y-2.5 text-xs"
                            >
                              <div className="flex items-center justify-between border-b border-[#DDD4C6] pb-2">
                                <span className="font-semibold text-[#14110F]">{comp.name}</span>
                                {comp.isSelf && (
                                  <span className="text-[10px] font-mono uppercase text-[#D95D39]">
                                    Target
                                  </span>
                                )}
                              </div>

                              {aspect.key === "pricing" && (
                                <p className="text-xs text-[#14110F] font-mono font-medium">{comp.pricing}</p>
                              )}
                              {aspect.key === "positioning" && (
                                <p className="text-xs text-[#6E655D] leading-relaxed">{comp.positioning}</p>
                              )}
                              {aspect.key === "features" && (
                                <div className="space-y-1">
                                  {(comp.keyFeatures || []).map((f, fidx) => (
                                    <div key={fidx} className="flex items-start gap-1.5 text-xs text-[#14110F]">
                                      <span className="text-[#D95D39] select-none">•</span>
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

                {activeTab === "advisor" && (
                  <div className="p-5 sm:p-6 space-y-4">
                    <div className="border border-[#DDD4C6] rounded-xl bg-[#F6F2EB] p-5 space-y-4">
                      <div className="flex items-center justify-between border-b border-[#DDD4C6] pb-3">
                        <div className="flex items-center gap-2">
                          <MessageSquare className="h-4 w-4 text-[#D95D39]" />
                          <span className="text-xs font-semibold text-[#14110F] tracking-wide">
                            Strategy Advisor Interaction
                          </span>
                        </div>
                        <span className="text-[10px] font-mono text-[#8A661B]">
                          Source-grounded analysis
                        </span>
                      </div>
                      {STATIC_ADVISOR_QNAS.map((msg, idx) => (
                        <div
                          key={idx}
                          className={`p-4 rounded-xl text-xs leading-relaxed space-y-2 ${
                            msg.role === "user"
                              ? "bg-[#EBE4D8] border border-[#DDD4C6] text-[#14110F] font-medium"
                              : "bg-[#FCF9F4] border border-[#DDD4C6] text-[#14110F]"
                          }`}
                        >
                          <div className="text-[11px] font-semibold text-[#6E655D] flex items-center gap-1.5">
                            {msg.role === "user" ? (
                              <span>You asked</span>
                            ) : (
                              <>
                                <Sparkles className="h-3 w-3 text-[#D95D39]" />
                                <span>Advisor synthesis</span>
                              </>
                            )}
                          </div>
                          <p className="text-xs text-[#14110F] leading-relaxed">{msg.text}</p>
                          {msg.sources && (
                            <div className="pt-2.5 border-t border-[#DDD4C6] flex flex-wrap items-center gap-2">
                              <span className="text-[10px] text-[#6E655D] font-mono">Sources cited:</span>
                              {msg.sources.map((src, sidx) => (
                                <a
                                  key={sidx}
                                  href={src.uri}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="group inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded border border-[#DDD4C6] bg-[#F6F2EB] text-[#14110F] hover:border-[#D95D39] transition-all"
                                >
                                  <span>{src.title}</span>
                                  <ExternalLink className="h-2.5 w-2.5 opacity-60 transition-transform group-hover:translate-x-0.5" />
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
        </motion.section>

        {/* ============================================================
            BEAT 4 — SUMMIT HORIZON CTA & FOOTER (End of 3D Flight)
            ============================================================ */}
        <motion.section
          ref={ctaRef}
          style={prefersReducedMotion ? undefined : { scale: ctaScale, y: ctaY }}
          className="pt-20 sm:pt-28 pb-8 space-y-16 scroll-mt-24"
        >
          <div className="rounded-3xl bg-[#D95D39] text-[#FAF6F0] p-8 sm:p-14 text-center space-y-6 max-w-4xl mx-auto shadow-[0_24px_60px_-20px_rgba(217,93,57,0.45)]">
            <h2 className="text-2xl sm:text-4xl font-semibold tracking-tight">
              Map your market{" "}
              <span className="font-serif-header italic font-normal text-[#FAF6F0]">
                for free
              </span>
            </h2>
            <p className="text-xs sm:text-base text-[#FAF6F0]/85 max-w-md mx-auto leading-relaxed">
              Pricing and positioning pulled directly from each competitor&apos;s website with verifiable citations.
            </p>
            <div className="pt-2 flex items-center justify-center">
              <Button
                size="lg"
                onClick={onStartAudit}
                className="group h-12 px-8 text-sm font-medium gap-3 cursor-pointer shadow-md bg-[#14110F] hover:bg-[#221C18] text-[#FAF6F0] active:scale-[0.98] transition-all duration-150 rounded-full"
              >
                <span>Start free audit</span>
                <ArrowRight className="h-4 w-4 text-[#C89B3C] transition-transform duration-150 group-hover:translate-x-0.5" />
              </Button>
            </div>
          </div>

          <div className="bg-background/80 backdrop-blur-md rounded-2xl border border-border/60 p-2">
            <Footer onStartAudit={onStartAudit} />
          </div>
        </motion.section>
      </div>
    </div>
  )
}
