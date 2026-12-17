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

interface Message {
  role: "user" | "advisor"
  content: string
  question?: string
  sources?: { title: string; uri: string }[]
  recalledMemories?: AdvisorMemoryInfluence[]
  detectedChanges?: AdvisorDetectedChangePreview[]
}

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
            <h3 key={idx} className="font-semibold text-base text-foreground pt-2 border-b border-border pb-1.5">
              {trimmed.replace(/^##\s+/, "")}
            </h3>
          )
        }

        // Bullet points (- or *)
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const rawText = trimmed.replace(/^[-*]\s+/, "")
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="text-muted-foreground select-none">•</span>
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

  const currentReportId = useRef<string | null>(null)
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
      currentReportId.current = report.id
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

  // Reset conversation when a new audit report is loaded
  useEffect(() => {
    if (isAuditReady && report) {
      if (report.id !== currentReportId.current) {
        resetChatForCurrentAudit()
      }
    } else {
      currentReportId.current = null
      setMessages([])
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [report, isAuditReady])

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
        <div className="w-full max-w-md rounded-lg border border-border bg-card p-6 text-center space-y-4">
          <div className="mx-auto h-10 w-10 rounded-md border border-border bg-muted text-muted-foreground flex items-center justify-center">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-1">
            <h1 className="text-lg font-semibold tracking-tight text-foreground">
              Strategy advisor locked
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              The strategy advisor requires a completed competitor audit report. Run an audit first, then open the advisor.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-md font-medium h-9 px-4 bg-primary text-primary-foreground text-xs hover:bg-primary/90 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to audits</span>
          </Link>
        </div>
      </div>
    )
  }

  const selfComp = report.competitors.find(c => c.isSelf)

  return (
    <div className="flex flex-1 min-h-0 w-full">
      {/* Grounding Context Sidebar (desktop) */}
      <aside className="hidden lg:flex w-72 shrink-0 flex-col border-r border-border bg-card">
        <div className="p-4 border-b border-border space-y-3">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-full border border-border bg-muted text-foreground font-semibold text-xs flex items-center justify-center shrink-0">
              {report.businessName[0]?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0">
              <h2 className="font-semibold text-sm text-foreground truncate">
                {report.businessName}
              </h2>
              {report.website && (
                <p className="text-xs text-muted-foreground truncate">
                  {report.website}
                </p>
              )}
            </div>
          </div>

          {/* Meta details */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span>{report.scale} scale</span>
            <span>·</span>
            <span>{report.schemaType === "local" ? "Local schema" : "Website schema"}</span>
            {report.location && (
              <>
                <span>·</span>
                <span>{report.location}</span>
              </>
            )}
          </div>

          {report.description && (
            <p className="text-xs text-muted-foreground leading-relaxed line-clamp-3">
              {report.description}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium pb-1">
            <span>Competitors</span>
            <span>{report.competitors.length}</span>
          </div>

          {report.competitors.map((comp, idx) => (
            <div
              key={idx}
              className={`p-2.5 rounded-md border text-xs ${comp.isSelf ? "border-border bg-muted/30" : "border-border bg-card"}`}
            >
              <div className="flex items-center gap-2">
                <div className="h-6 w-6 rounded-full border border-border bg-muted text-[10px] font-medium flex items-center justify-center shrink-0 text-foreground">
                  {comp.name[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-medium text-foreground truncate">{comp.name}</span>
                    {comp.isSelf && (
                      <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-foreground border border-border shrink-0">
                        Target
                      </span>
                    )}
                    {comp.insufficientData && (
                      <span className="text-[10px] font-medium px-1.5 py-0.2 rounded bg-muted text-muted-foreground border border-border shrink-0">
                        Unreachable
                      </span>
                    )}
                  </div>
                  {comp.domain && (
                    <span className="text-[11px] text-muted-foreground block truncate mt-0.5">{comp.domain}</span>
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
        <header className="h-14 shrink-0 border-b border-border bg-card flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to audits"
              className="group h-8 w-8 shrink-0 rounded-md border border-border bg-background text-foreground hover:bg-muted hover:border-foreground/20 flex items-center justify-center transition-all duration-120 active:scale-[0.96] cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4 transition-transform duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-translate-x-0.5" />
            </Link>
            <div className="min-w-0">
              <h1 className="text-sm font-semibold tracking-tight text-foreground truncate">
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
            className="group h-8 gap-1.5 text-xs cursor-pointer active:scale-[0.98] transition-all duration-[120ms] hover:border-foreground/20"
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
                    <div className="h-7 w-7 rounded-full border border-border bg-muted text-foreground text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                      {report.businessName[0]?.toUpperCase() || "A"}
                    </div>
                    <div className="bg-card border border-border rounded-lg p-4 flex-1 min-w-0">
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

                      {/* Citation / source links - plain neutral links */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-3 pt-3 border-t border-border text-xs text-muted-foreground space-y-1.5">
                          <p className="font-medium text-foreground">Sources</p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            {msg.sources.map((src, sidx) => (
                              <a
                                key={sidx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={src.title}
                                className="group inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors duration-120 max-w-[280px] rounded-sm focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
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
                  <div className="bg-muted/60 border border-border rounded-lg p-3.5 max-w-[85%]">
                    <p className="text-sm text-foreground leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                )}
              </motion.div>
            ))}

            {messages.length <= 1 && !isLoading && (
              <div className="pt-2 pb-2">
                <p className="text-xs font-medium text-muted-foreground mb-2">
                  Suggested questions
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                      className="group p-3 rounded-lg border border-border bg-card hover:bg-muted/50 hover:border-foreground/20 text-left text-xs text-foreground transition-all duration-120 cursor-pointer active:scale-[0.98] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                    >
                      <span className="group-hover:text-primary transition-colors">{qText}</span>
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
                <div className="h-7 w-7 rounded-full border border-border bg-muted text-foreground text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5">
                  {report.businessName[0]?.toUpperCase() || "A"}
                </div>
                <div className="bg-card border border-border rounded-lg px-4 py-3 text-xs text-muted-foreground flex items-center gap-2.5">
                  <div className="flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-pulse" />
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-pulse [animation-delay:150ms]" />
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/60 animate-pulse [animation-delay:300ms]" />
                  </div>
                  <span>Advisor is analyzing...</span>
                </div>
              </motion.div>
            )}

            {error && (
              <div className="flex justify-center my-2">
                <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-2 rounded-md">
                  {error}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area */}
        <div className="shrink-0 border-t border-border bg-card p-3 sm:p-4">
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
              className="w-full bg-background border border-border text-foreground text-sm rounded-md px-3 py-2.5 pr-10 focus:outline-none focus:ring-1 focus:ring-ring transition-colors placeholder:text-muted-foreground resize-none leading-relaxed min-h-[42px] max-h-32 disabled:opacity-50"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="group absolute right-2 bottom-2.5 h-7 w-7 bg-primary text-primary-foreground rounded flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-all duration-120 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring shadow-2xs"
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
