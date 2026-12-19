"use client"

import { useState, useRef } from "react"
import { motion, useReducedMotion, useScroll, useTransform, useMotionValueEvent } from "framer-motion"
import {
  MessageSquare,
  ArrowRight,
  ExternalLink,
  Search,
  AlertCircle,
  CornerDownRight,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { Footer } from "./footer"
import { FullPageStoryBeam } from "./full-page-story-beam"
import {
  HeroPedestalWebGL,
  DiscoveryIsometricWebGL,
  ComparisonMatrix3DStage,
} from "./scrollytelling-webgl-3d"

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

const SCROLL_EASE = [0.22, 1, 0.36, 1] as const

export default function LandingView({ onStartAudit }: LandingViewProps) {
  const [activeTab, setActiveTab] = useState<"stage" | "table" | "aspects" | "advisor">("stage")
  const [heroInput, setHeroInput] = useState("")
  const [cycleIdx, setCycleIdx] = useState(0)
  const prefersReducedMotion = useReducedMotion()

  const heroTrackRef = useRef<HTMLElement>(null)
  const heroScrollRef = useRef(0)
  const dossierRef = useRef<HTMLElement>(null)
  const workflowRef = useRef<HTMLElement>(null)
  const ctaRef = useRef<HTMLElement>(null)

  const { scrollYProgress } = useScroll()

  // Chapter 01 — Instant Direct Scroll Choreography (zero spring delay)
  const { scrollYProgress: heroScroll } = useScroll({
    target: heroTrackRef,
    offset: ["start start", "end end"],
  })
  useMotionValueEvent(heroScroll, "change", (v) => {
    heroScrollRef.current = Math.min(Math.max(v, 0), 1)
  })

  const heroPedestalScale = useTransform(heroScroll, [0, 1], [1, 1.06])
  const heroPedestalY = useTransform(heroScroll, [0, 1], [0, -14])
  const heroContentY = useTransform(heroScroll, [0, 1], [0, -28])

  const handleHeroSubmit = (companyName?: string) => {
    const target = (companyName || heroInput).trim()
    if (target && typeof window !== "undefined") {
      sessionStorage.setItem("competeintel:prefill-business", target)
    }
    onStartAudit()
  }

  return (
    <div className="relative pb-16 overflow-x-clip">
      {/* Continuous Full-Page Scrollytelling Signal Thread (0% Hero -> 100% Footer) */}
      <FullPageStoryBeam />

      {/* Top Hairline Scroll Progress (GPU-only, instant tracking) */}
      <motion.div
        className="fixed top-0 left-0 right-0 h-[2px] bg-gradient-to-r from-[#D95D39] via-[#C89B3C] to-[#D95D39] z-50 pointer-events-none origin-left will-change-transform"
        style={{ scaleX: prefersReducedMotion ? 1 : scrollYProgress }}
        aria-hidden="true"
      />

      <div className="relative z-10 max-w-6xl xl:max-w-[1240px] mx-auto px-4 sm:px-6 space-y-12 sm:space-y-16">
        {/* ============================================================
            CHAPTER 01 — SIDE-BY-SIDE HERO + 3D PEDESTAL (INSTANT SCROLL)
            ============================================================ */}
        <section ref={heroTrackRef} className="relative pt-8 sm:pt-14 pb-4">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 lg:gap-10 items-center">
            {/* Left Column: Headline, Description & Domain Input */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, ease: SCROLL_EASE }}
              style={prefersReducedMotion ? undefined : { y: heroContentY }}
              className="md:col-span-6 space-y-5 text-center md:text-left will-change-transform"
            >
              <div className="text-[11px] font-mono uppercase tracking-[0.22em] text-muted-foreground">
                CompeteIntel · Competitive Intelligence
              </div>
              <h1 className="font-serif-header text-4xl sm:text-5xl lg:text-[3.55rem] font-normal tracking-tight text-foreground leading-[1.06]">
                Know Where Every
                <br />
                Competitor Stands.
              </h1>
              <p className="text-sm sm:text-base text-muted-foreground max-w-lg mx-auto md:mx-0 leading-relaxed">
                Enter your website to discover real competitors, extract public pricing and features with source URLs, and track changes over time.
              </p>

              {/* Pill Domain Input Bar */}
              <div className="max-w-lg mx-auto md:mx-0 w-full pt-1">
                <form
                  onSubmit={(e) => {
                    e.preventDefault()
                    handleHeroSubmit()
                  }}
                  className="flex items-center gap-2 pl-4 pr-1.5 py-1.5 rounded-full bg-card/96 border border-border focus-within:border-[#D95D39] transition-colors shadow-xl"
                >
                  <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                  <input
                    type="text"
                    placeholder="Enter domain, e.g. puma.com"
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
                    className="group h-9 px-4 sm:px-5 text-xs font-medium gap-1.5 rounded-full cursor-pointer shrink-0 bg-[#D95D39] hover:bg-[#c34f2d] text-[#FAF6F0] transition-colors whitespace-nowrap"
                  >
                    <span>Start Audit</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover:translate-x-0.5" />
                  </Button>
                </form>
              </div>
            </motion.div>

            {/* Right Column: 3D "YOUR BRAND" Pedestal with direct scroll-driven rotation & parallax */}
            <motion.div
              initial={prefersReducedMotion ? false : { opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.65, ease: SCROLL_EASE }}
              style={
                prefersReducedMotion
                  ? undefined
                  : { scale: heroPedestalScale, y: heroPedestalY }
              }
              className="md:col-span-6 will-change-transform"
            >
              <HeroPedestalWebGL externalScrollRef={heroScrollRef} />
            </motion.div>
          </div>
        </section>

        {/* Animated Hairline Chapter Divider */}
        <motion.div
          initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.7, ease: SCROLL_EASE }}
          className="h-px w-full bg-gradient-to-r from-transparent via-border to-transparent origin-left"
          aria-hidden="true"
        />

        {/* ============================================================
            CHAPTER 02 — PINNED SCROLLYTELLING THEATER (THREE.JS 3D)
            ============================================================ */}
        <section ref={workflowRef} id="workflow" className="scroll-mt-16">
          <DiscoveryIsometricWebGL />
        </section>

        {/* Animated Hairline Chapter Divider */}
        <motion.div
          initial={prefersReducedMotion ? false : { scaleX: 0, opacity: 0 }}
          whileInView={{ scaleX: 1, opacity: 1 }}
          viewport={{ once: true, amount: 0.5 }}
          transition={{ duration: 0.7, ease: SCROLL_EASE }}
          className="h-px w-full bg-gradient-to-r from-transparent via-border to-transparent origin-left"
          aria-hidden="true"
        />

        {/* ============================================================
            CHAPTER 03 — 3D COMPARISON MATRIX & AI STRATEGY
            ============================================================ */}
        <section ref={dossierRef} id="preview" className="space-y-8 scroll-mt-24">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 0.3 }}
            transition={{ duration: 0.55, ease: SCROLL_EASE }}
            className="space-y-2.5 max-w-2xl"
          >
            <div className="text-[11px] font-mono uppercase tracking-[0.2em] text-[#C89B3C]">
              Chapter 03 · Output
            </div>
            <h2 className="font-serif-header text-3xl sm:text-4xl font-normal tracking-tight text-foreground leading-tight">
              Comparison Matrix
              <br />
              &amp; Strategy Advisor
            </h2>
          </motion.div>

          {activeTab === "stage" ? (
            <ComparisonMatrix3DStage />
          ) : (
            <div className="rounded-3xl bg-[#F5EFE6] text-[#14110F] p-5 sm:p-8 border border-[#DDD4C6] shadow-2xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#DDD4C6] pb-4">
                <div className="flex items-baseline gap-3">
                  <span className="text-sm font-semibold text-[#14110F] tracking-tight">
                    Acme Analytics
                  </span>
                  <span className="text-[11px] font-mono text-[#6E655D]">
                    acmeanalytics.io · 4 entities audited
                  </span>
                </div>
                <span className="text-[11px] font-mono text-[#8A661B]">
                  Sample verified dossier
                </span>
              </div>

              <div className="rounded-2xl border border-[#DDD4C6] bg-[#FCF9F4] overflow-hidden">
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
                                <CornerDownRight className="h-3 w-3 text-[#D95D39]" />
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
          )}

          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-5 sm:gap-x-8 gap-y-2 border-b border-border/70 pt-2">
            {(
              [
                { id: "stage", label: "Overview" },
                { id: "table", label: "Full Matrix" },
                { id: "aspects", label: "By Dimension" },
                { id: "advisor", label: "Advisor Log" },
              ] as const
            ).map((tab) => {
              const isActive = activeTab === tab.id
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`pb-2.5 text-[10px] sm:text-xs font-mono uppercase tracking-[0.12em] sm:tracking-[0.14em] border-b-2 -mb-px whitespace-nowrap cursor-pointer transition-colors ${
                    isActive
                      ? "border-[#D95D39] text-foreground"
                      : "border-transparent text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tab.label}
                </button>
              )
            })}
          </div>
        </section>

        {/* ============================================================
            FINAL CTA & FOOTER (Story Beam Convergence Point)
            ============================================================ */}
        <section
          ref={ctaRef}
          className="pt-8 pb-8 space-y-16 scroll-mt-24"
        >
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 36, scale: 0.96 }}
            whileInView={{ opacity: 1, y: 0, scale: 1 }}
            viewport={{ once: true, amount: 0.25 }}
            transition={{ duration: 0.7, ease: SCROLL_EASE }}
            className="relative rounded-3xl bg-[#D95D39] text-[#FAF6F0] p-8 sm:p-14 text-center space-y-6 max-w-4xl mx-auto shadow-[0_24px_60px_-20px_rgba(217,93,57,0.5)] overflow-hidden"
          >
            {/* Subtle Gold Convergence Halo tied to the end of the story beam */}
            <div
              className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-72 h-40 rounded-full bg-[#FAF6F0]/15 blur-3xl"
              aria-hidden="true"
            />
            <div className="relative z-10 text-[11px] font-mono uppercase tracking-[0.22em] text-[#FAF6F0]/80">
              Run an Audit
            </div>
            <h2 className="relative z-10 font-serif-header text-3xl sm:text-4xl font-normal tracking-tight">
              Compare your market{" "}
              <span className="italic">
                with real sources.
              </span>
            </h2>
            <p className="relative z-10 text-xs sm:text-base text-[#FAF6F0]/85 max-w-md mx-auto leading-relaxed">
              Discover competitors, inspect pricing and feature gaps, and ask follow-up questions grounded in your audit.
            </p>
            <div className="relative z-10 pt-2 flex items-center justify-center">
              <Button
                size="lg"
                onClick={onStartAudit}
                className="group h-12 px-8 text-sm font-medium gap-3 cursor-pointer shadow-md bg-[#14110F] hover:bg-[#221C18] text-[#FAF6F0] active:scale-[0.98] transition-all duration-150 rounded-full"
              >
                <span>Start audit</span>
                <ArrowRight className="h-4 w-4 text-[#C89B3C] transition-transform duration-150 group-hover:translate-x-0.5" />
              </Button>
            </div>
          </motion.div>

          <Footer onStartAudit={onStartAudit} />
        </section>
      </div>
    </div>
  )
}
