"use client"

import { useState, useRef, useEffect } from "react"
import Link from "next/link"
import { motion } from "framer-motion"
import {
  ArrowLeft,
  Send,
  ExternalLink,
  Lock,
  RotateCcw,
  Loader2,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { useAuth } from "@/lib/authContext"
import { MOTION } from "@/lib/motion"
import {
  AdvisorFeedbackBar,
  type AdvisorDetectedChangePreview,
  type AdvisorMemoryInfluence,
} from "@/components/advisor-feedback-bar"
import { RECENT_INFLUENCE_STORAGE_KEY } from "@/components/memory-explorer"
import {
  loadAdvisorMessages,
  saveAdvisorMessages,
  clearAdvisorMessages,
  type StoredAdvisorMessage,
} from "@/lib/advisorSession"

type Message = StoredAdvisorMessage

function formatAuditContext(report: AuditReport): string {
  const compDetails = (report.competitors || []).map((c, i) => {
    const isTarget = c.isSelf
    if (c.insufficientData) {
      return `[${isTarget ? "TARGET BUSINESS" : `COMPETITOR #${i + 1}`}: ${c.name}]
- Domain: ${c.domain || "Not provided"}
- Audit Status: INSUFFICIENT DATA / WEBSITE UNREACHABLE (${c.reason || "Site could not be reached or returned no content"})
- Note: This website could not be scraped. Explicitly state that website data is unavailable due to an unreachable domain rather than guessing or fabricating specific pricing, features, or positioning.`
    }

    const isThin = isCompetitorThinData(c)
    if (isThin) {
      const fields = [
        `[${isTarget ? "TARGET BUSINESS" : `COMPETITOR #${i + 1}`}: ${c.name}]`,
        c.domain ? `- Domain: ${c.domain}` : null,
        c.domain ? `- Source URLs: https://${c.domain.replace(/^https?:\/\//, "")}` : null,
        `- Audit Status: THIN DATA / LIMITED AUDIT DATA (Website scraped successfully, but published pricing/features are largely empty, unlisted, or restricted)`,
        `- Note: Limited audit data was extracted for this competitor. You must explicitly acknowledge that direct audit data is limited rather than guessing or inventing specific pricing, menu items, dishes, or product features. If discussing this competitor, clearly state that audit data is limited, or explicitly cite general web research if general public knowledge is referenced.`,
        c.productSummary ? `- Product Summary: ${c.productSummary}` : null,
        c.pricing ? `- Pricing: ${c.pricing}` : null,
        c.positioning ? `- Positioning: ${c.positioning}` : null,
        c.teamSignal ? `- Team Signal: ${c.teamSignal}` : null,
        c.category ? `- Category: ${c.category}` : null,
        c.whatTheyOffer && c.whatTheyOffer.length > 0 ? `- What They Offer: ${c.whatTheyOffer.join(", ")}` : null,
        c.keyFeatures && c.keyFeatures.length > 0 ? `- Key Features: ${c.keyFeatures.join(", ")}` : null,
        c.serviceArea ? `- Service Area: ${c.serviceArea}` : null,
        c.contactInfo ? `- Contact Info: ${c.contactInfo}` : null
      ].filter(Boolean)
      return fields.join("\n")
    }

    const fields = [
      `[${isTarget ? "TARGET BUSINESS" : `COMPETITOR #${i + 1}`}: ${c.name}]`,
      c.domain ? `- Domain: ${c.domain}` : null,
      c.domain ? `- Source URLs: https://${c.domain.replace(/^https?:\/\//, "")}` : null,
      `- Audit Status: VERIFIED / FULLY POPULATED DATA`,
      c.productSummary ? `- Product Summary: ${c.productSummary}` : null,
      c.pricing ? `- Pricing: ${c.pricing}` : null,
      c.positioning ? `- Positioning: ${c.positioning}` : null,
      c.teamSignal ? `- Team Signal: ${c.teamSignal}` : null,
      c.category ? `- Category: ${c.category}` : null,
      c.whatTheyOffer && c.whatTheyOffer.length > 0 ? `- What They Offer: ${c.whatTheyOffer.join(", ")}` : null,
      c.keyFeatures && c.keyFeatures.length > 0 ? `- Key Features: ${c.keyFeatures.join(", ")}` : null,
      c.serviceArea ? `- Service Area: ${c.serviceArea}` : null,
      c.contactInfo ? `- Contact Info: ${c.contactInfo}` : null
    ].filter(Boolean)
    return fields.join("\n")
  }).join("\n\n")

  return `RESOLVED BUSINESS PROFILE:
- Business Name: ${report.businessName}
- Website: ${report.website || "Not provided"}
- Description: ${report.description || "Not provided"}
- Location/Service Area: ${report.location || "Global"}
- Operational Scale: ${report.scale || "startup"}
- Schema Type: ${report.schemaType || "scraped"}

EXTRACTED COMPETITOR AUDIT MATRIX:
${compDetails}`
}

function FormattedMessageContent({ content }: { content: string }) {
  const lines = content.split("\n")

  return (
    <div className="space-y-2 text-foreground text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-2" />
        }

        // Headers (### or ##)
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="font-semibold text-sm text-foreground pt-2 border-b border-border/60 pb-1">
              {trimmed.replace(/^###\s+/, "")}
            </h4>
          )
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="font-serif-header font-normal text-base text-foreground pt-2 border-b border-border/70 pb-1.5">
              {trimmed.replace(/^##\s+/, "")}
            </h3>
          )
        }

        // Bullet points (- or *)
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const rawText = trimmed.replace(/^[-*]\s+/, "")
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-[#D95D39] select-none">•</span>
              <span>{parseInlineBold(rawText)}</span>
            </div>
          )
        }

        // Numbered list (e.g. 1. 2.)
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/)
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-medium text-muted-foreground text-xs min-w-[16px] shrink-0 mt-0.5">{numMatch[1]}.</span>
              <span>{parseInlineBold(numMatch[2])}</span>
            </div>
          )
        }

        return <p key={idx}>{parseInlineBold(line)}</p>
      })}
    </div>
  )
}

function parseInlineBold(text: string) {
  const parts = text.split(/(\*\*.*?\*\*)/g)
  return parts.map((part, i) => {
    if (part.startsWith("**") && part.endsWith("**")) {
      return (
        <strong key={i} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return part
  })
}

export function AdvisorWorkspace({ report }: { report: AuditReport | null }) {
  const { user } = useAuth()
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentSessionKey = useRef<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const scrollContainerRef = useRef<HTMLDivElement>(null)
  const isInitialScrollRef = useRef(true)
  const inputRef = useRef<HTMLTextAreaElement>(null)

  const isAuditReady = Boolean(
    report &&
    report.businessName &&
    Array.isArray(report.competitors) &&
    report.competitors.length > 0
  )

  const resetChatForCurrentAudit = () => {
    if (report) {
      currentSessionKey.current = `${report.id}:${user?.id || "guest"}`
      clearAdvisorMessages(report.id, user?.id)
      setMessages([
        {
          role: "advisor",
          content: `I'm your startup strategy advisor for **${report.businessName}**. I have reviewed your resolved profile and all ${report.competitors.length} extracted competitor datasets. What strategic or scaling questions can I answer for you?`
        }
      ])
      setError(null)
      setInput("")
      isInitialScrollRef.current = true
    }
  }

  // Restore saved conversation or initialize greeting when audit report / user loads
  useEffect(() => {
    if (isAuditReady && report) {
      const nextKey = `${report.id}:${user?.id || "guest"}`
      if (nextKey !== currentSessionKey.current) {
        currentSessionKey.current = nextKey
        const saved = loadAdvisorMessages(report.id, user?.id)
        if (saved && saved.length > 0) {
          setMessages(saved)
          setError(null)
          isInitialScrollRef.current = true
        } else {
          setMessages([
            {
              role: "advisor",
              content: `I'm your startup strategy advisor for **${report.businessName}**. I have reviewed your resolved profile and all ${report.competitors.length} extracted competitor datasets. What strategic or scaling questions can I answer for you?`
            }
          ])
          setError(null)
          setInput("")
          isInitialScrollRef.current = true
        }
      }
    } else {
      currentSessionKey.current = null
      setMessages([])
    }
  }, [report, isAuditReady, user?.id])

  // Persist conversation changes per report and user
  useEffect(() => {
    if (isAuditReady && report && messages.length > 0) {
      saveAdvisorMessages(report.id, report.businessName, user?.id, messages)
    }
  }, [messages, isAuditReady, report, user?.id])

  // Smart autoscroll: smooth-scroll only if user is already near bottom (or first render)
  useEffect(() => {
    const container = scrollContainerRef.current
    if (!container) return
    if (isInitialScrollRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: "auto" })
      isInitialScrollRef.current = false
      return
    }
    const isNearBottom = container.scrollHeight - container.scrollTop - container.clientHeight < 140
    if (isNearBottom) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
    }
  }, [messages, isLoading])

  useEffect(() => {
    if (isAuditReady) {
      const t = setTimeout(() => inputRef.current?.focus(), 150)
      return () => clearTimeout(t)
    }
  }, [isAuditReady])

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!input.trim() || isLoading || !isAuditReady || !report) return

    const userMsg = input.trim()
    setInput("")
    setError(null)
    setMessages(prev => [...prev, { role: "user", content: userMsg }])
    setIsLoading(true)

    try {
      const competitorData = formatAuditContext(report)
      const auditedCompanies = (report.competitors || []).map(c => c.name)

      const res = await fetch("/api/advisor-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          question: userMsg,
          competitorData,
          auditedCompanies,
          workspaceKey: report.businessName,
          targetBusinessName: report.businessName,
          conversationHistory: messages.slice(-12).map((m) => ({
            role: m.role,
            content: m.content.slice(0, 3500),
          })),
        })
      })

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}))
        throw new Error(errorBody.error || "Advisor request failed")
      }

      const data = await res.json()
      const recalledMemories: AdvisorMemoryInfluence[] = Array.isArray(data.recalledMemories)
        ? data.recalledMemories
        : []
      const detectedChanges: AdvisorDetectedChangePreview[] = Array.isArray(data.detectedChanges)
        ? data.detectedChanges
        : []

      if (typeof window !== "undefined" && (recalledMemories.length > 0 || detectedChanges.length > 0)) {
        try {
          const prevRaw = localStorage.getItem(RECENT_INFLUENCE_STORAGE_KEY)
          const prevList = prevRaw ? JSON.parse(prevRaw) : []
          const nextList = [
            {
              userId: user?.id,
              workspaceKey: report.businessName,
              question: userMsg,
              timestamp: new Date().toISOString(),
              recalledMemories: recalledMemories.slice(0, 4),
              detectedChanges: detectedChanges.slice(0, 4),
            },
            ...(Array.isArray(prevList) ? prevList : []),
          ].slice(0, 12)
          localStorage.setItem(RECENT_INFLUENCE_STORAGE_KEY, JSON.stringify(nextList))
        } catch {}
      }

      setMessages(prev => [
        ...prev,
        {
          role: "advisor",
          content: data.answer,
          question: userMsg,
          sources: data.sources,
          recalledMemories,
          detectedChanges,
        }
      ])
    } catch (err: any) {
      setError(err.message || "Failed to get response from Advisor")
    } finally {
      setIsLoading(false)
    }
  }

  /* Locked state: the advisor section is not usable without a completed audit */
  if (!isAuditReady || !report) {
    return (
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="w-full max-w-md p-1 rounded-2xl border border-border/80 bg-muted/20 shadow-xl">
          <div className="rounded-[calc(1rem-2px)] border border-border/60 bg-card p-6 text-center space-y-4">
            <div className="mx-auto h-11 w-11 rounded-full border border-[#D95D39]/30 bg-[#D95D39]/10 text-[#D95D39] flex items-center justify-center">
              <Lock className="h-5 w-5" />
            </div>
            <div className="space-y-1.5">
              <h1 className="font-serif-header text-xl font-normal tracking-tight text-foreground">
                Strategy advisor locked
              </h1>
              <p className="text-xs text-muted-foreground leading-relaxed">
                The strategy advisor requires a completed competitor audit report. Run an audit first, then open the advisor.
              </p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center justify-center gap-2 rounded-full font-medium h-9 px-5 bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] text-xs transition-colors shadow-sm"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Back to audits</span>
            </Link>
          </div>
        </div>
      </div>
    )
  }

  const selfComp = report.competitors.find(c => c.isSelf)

  return (
    <div className="flex flex-1 min-h-0 w-full">
      {/* Grounding Context Sidebar (desktop) */}
      <aside className="hidden lg:flex w-76 shrink-0 flex-col border-r border-border/70 bg-card/60">
        <div className="p-4 border-b border-border/70 space-y-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-full border border-[#D95D39]/30 bg-[#D95D39]/10 text-[#D95D39] font-serif-header text-base flex items-center justify-center shrink-0">
              {report.businessName[0]?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0">
              <h2 className="font-serif-header font-normal text-base text-foreground truncate">
                {report.businessName}
              </h2>
              {report.website && (
                <p className="text-[11px] font-mono text-muted-foreground truncate">
                  {report.website}
                </p>
              )}
            </div>
          </div>

          {/* Meta details */}
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
            <span className="px-2 py-0.5 rounded-full border border-border/70 bg-muted/30">
              {report.scale} scale
            </span>
            <span className="px-2 py-0.5 rounded-full border border-border/70 bg-muted/30">
              {report.schemaType === "local" ? "Local schema" : "Website schema"}
            </span>
            {report.location && (
              <span className="px-2 py-0.5 rounded-full border border-border/70 bg-muted/30">
                {report.location}
              </span>
            )}
          </div>

          {report.description && (
            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
              {report.description}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <div className="flex items-center justify-between text-[11px] text-muted-foreground font-medium pb-1">
            <span>Competitors in context</span>
            <span className="font-mono px-1.5 py-0.5 rounded-full bg-muted/40 border border-border/60 text-[10px]">
              {report.competitors.length}
            </span>
          </div>

          {report.competitors.map((comp, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-lg border border-l-2 text-xs transition-colors ${
                comp.isSelf
                  ? "border-border/80 border-l-[#D95D39] bg-[#D95D39]/[0.04]"
                  : "border-border/70 border-l-transparent bg-card"
              }`}
            >
              <div className="flex items-center gap-2.5">
                <div className={`h-7 w-7 rounded-md border text-[11px] font-mono font-semibold flex items-center justify-center shrink-0 ${
                  comp.isSelf
                    ? "border-[#D95D39]/40 bg-[#D95D39]/12 text-[#D95D39]"
                    : "border-border bg-muted/60 text-foreground"
                }`}>
                  {comp.name[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-foreground truncate">{comp.name}</span>
                    {comp.isSelf && (
                      <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-[#C89B3C]/12 text-[#C89B3C] border border-[#C89B3C]/30 shrink-0">
                        Target
                      </span>
                    )}
                    {comp.insufficientData && (
                      <span className="font-mono text-[9px] uppercase tracking-wider px-1.5 py-0.5 rounded bg-muted text-muted-foreground border border-border shrink-0">
                        Unreachable
                      </span>
                    )}
                  </div>
                  {comp.domain && (
                    <span className="text-[11px] font-mono text-muted-foreground block truncate mt-0.5">{comp.domain}</span>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </aside>

      {/* Chat Column */}
      <section className="flex flex-col flex-1 min-w-0">
        {/* Workspace Header */}
        <header className="h-15 shrink-0 border-b border-border/70 bg-card/80 backdrop-blur-sm flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to audits"
              className="group h-8.5 w-8.5 shrink-0 rounded-full border border-border/70 bg-background/80 text-foreground hover:bg-muted hover:border-foreground/30 flex items-center justify-center transition-all duration-120 active:scale-[0.96] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5" />
            </Link>
            <div className="min-w-0">
              <h1 className="font-serif-header text-lg font-normal tracking-tight text-foreground truncate">
                Strategy advisor
              </h1>
              <p className="text-xs text-muted-foreground truncate">
                {report.businessName}{report.website ? ` · ${report.website}` : ""}
              </p>
            </div>
          </div>

          <Button
            variant="outline"
            size="sm"
            onClick={resetChatForCurrentAudit}
            className="group h-8 gap-1.5 text-xs rounded-full border-border/70 cursor-pointer active:scale-[0.98] transition-all duration-[120ms] hover:border-foreground/30"
          >
            <RotateCcw className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-90" />
            <span>Reset</span>
          </Button>
        </header>

        {/* Messages Area */}
        <div ref={scrollContainerRef} className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-6 space-y-5">
            {messages.map((msg, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                {msg.role === "advisor" ? (
                  <div className="flex items-start gap-3 max-w-full w-full">
                    <div className="h-8 w-8 rounded-full border border-[#D95D39]/30 bg-[#D95D39]/10 text-[#D95D39] text-sm font-serif-header flex items-center justify-center shrink-0 mt-0.5">
                      {report.businessName[0]?.toUpperCase() || "A"}
                    </div>
                    <div className="bg-card border border-border/80 rounded-2xl p-5 flex-1 min-w-0 shadow-2xs">
                      <FormattedMessageContent content={msg.content} />

                      {i > 0 && (
                        <AdvisorFeedbackBar
                          workspaceKey={report.businessName}
                          question={msg.question}
                          answer={msg.content}
                          recalledMemories={msg.recalledMemories}
                          detectedChanges={msg.detectedChanges}
                        />
                      )}

                      {/* Citation / source links - editorial pills */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3.5 pt-3 border-t border-border/70 text-xs text-muted-foreground space-y-2">
                          <p className="text-[11px] font-medium text-foreground">Sources</p>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src, sidx) => (
                              <a
                                key={sidx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={src.title}
                                className="group inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border border-border/70 bg-muted/30 text-[11px] text-muted-foreground hover:text-foreground hover:border-[#D95D39]/50 transition-colors duration-120 max-w-[280px] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                              >
                                <ExternalLink className="h-3 w-3 shrink-0 transition-transform duration-120 group-hover:translate-x-0.5" />
                                <span className="truncate">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#D95D39]/10 border border-[#D95D39]/25 rounded-2xl px-4 py-3 max-w-[85%]">
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                )}
              </motion.div>
            ))}

            {messages.length <= 1 && !isLoading && (
              <div className="pt-2 pb-2">
                <p className="text-xs font-medium text-muted-foreground mb-2.5">
                  Suggested questions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    "How should we position our pricing against competitors?",
                    "What are our competitors' main weaknesses?",
                    `Where is the clearest market gap for ${report.businessName}?`,
                    "Draft a short pitch differentiating our offer."
                  ].map((qText, qIdx) => (
                      <button
                        key={qIdx}
                        type="button"
                        onClick={() => {
                          setInput(qText)
                          setTimeout(() => inputRef.current?.focus(), 50)
                        }}
                        className="group p-3.5 rounded-xl border border-border/80 border-l-2 border-l-transparent bg-card hover:bg-muted/25 hover:border-border hover:border-l-[#D95D39] text-left text-xs text-foreground transition-all duration-150 cursor-pointer active:scale-[0.98] flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                      >
                        <span className="leading-relaxed group-hover:text-foreground transition-colors">{qText}</span>
                        <span className="font-mono text-[11px] text-muted-foreground group-hover:text-[#D95D39] group-hover:translate-x-0.5 transition-all shrink-0">
                          →
                        </span>
                      </button>
                  ))}
                </div>
              </div>
            )}

            {isLoading && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: MOTION.duration.normal, ease: MOTION.ease }}
                className="flex items-start gap-3"
              >
                <div className="h-8 w-8 rounded-full border border-[#D95D39]/30 bg-[#D95D39]/10 text-[#D95D39] text-sm font-serif-header flex items-center justify-center shrink-0 mt-0.5">
                  {report.businessName[0]?.toUpperCase() || "A"}
                </div>
                <div className="bg-card border border-border/80 rounded-2xl px-4 py-3 text-xs text-muted-foreground flex items-center gap-2.5">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39]/70 animate-pulse" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39]/70 animate-pulse [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-[#D95D39]/70 animate-pulse [animation-delay:300ms]" />
                  </div>
                  <span>Advisor is analyzing...</span>
                </div>
              </motion.div>
            )}

            {error && (
              <div className="flex justify-center my-2">
                <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3.5 py-2 rounded-xl">
                  {error}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="shrink-0 border-t border-border/70 bg-card/80 backdrop-blur-sm p-3.5 sm:p-4">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto relative flex items-end">
            <textarea
              ref={inputRef}
              rows={1}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault()
                  handleSubmit(e)
                }
              }}
              placeholder={`Ask a question about ${report.businessName}...`}
              className="w-full bg-background/90 border border-border text-foreground text-sm rounded-2xl px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60 transition-colors placeholder:text-muted-foreground resize-none leading-relaxed min-h-[44px] max-h-32 disabled:opacity-50"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="group absolute right-2.5 bottom-2 h-8 w-8 bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] rounded-full flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all duration-120 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring shadow-2xs"
              aria-label="Send message"
            >
              {isLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5 transition-transform duration-120 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />}
            </button>
          </form>
          <p className="max-w-3xl mx-auto mt-2 text-[11px] text-muted-foreground text-center">
            Grounded in the {report.competitors.length}-competitor audit report.
          </p>
        </div>
      </section>
    </div>
  )
}
