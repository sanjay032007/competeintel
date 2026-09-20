"use client"

import { useState, useRef, useEffect } from "react"
import Link from "next/link"
import {
  ArrowLeft,
  Send,
  ExternalLink,
  Lock,
  RotateCcw,
  Globe,
  ShieldCheck,
  CheckCircle2,
  MapPin,
  Info,
  MessageSquare,
  Lightbulb,
  TrendingUp,
  ShieldAlert,
  Target,
  PenTool,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"

interface Message {
  role: "user" | "advisor"
  content: string
  sources?: { title: string; uri: string }[]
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

/**
 * Lightweight markdown-like formatter for bullet points, bold tags, and headers
 * without pulling in heavy external dependencies.
 */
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
            <h4 key={idx} className="font-serif-header font-black text-base text-foreground pt-2 border-b border-border/60 pb-1">
              {trimmed.replace(/^###\s+/, "")}
            </h4>
          )
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="font-serif-header font-black text-lg text-foreground pt-2 border-b border-border pb-1.5">
              {trimmed.replace(/^##\s+/, "")}
            </h3>
          )
        }

        // Bullet points (- or *)
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const rawText = trimmed.replace(/^[-*]\s+/, "")
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="h-1.5 w-1.5 rounded-full bg-primary mt-2 shrink-0" />
              <span>{parseInlineBold(rawText)}</span>
            </div>
          )
        }

        // Numbered list (e.g. 1. 2.)
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/)
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2.5 pl-1">
              <span className="font-bold text-primary text-xs min-w-[16px] shrink-0 mt-0.5">{numMatch[1]}.</span>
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
        <strong key={i} className="font-black text-foreground">
          {part.slice(2, -2)}
        </strong>
      )
    }
    return part
  })
}

export function AdvisorWorkspace({ report }: { report: AuditReport | null }) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const currentReportId = useRef<string | null>(null)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)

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

  // Scroll to bottom on new messages & focus input when the workspace opens
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [messages])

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
        body: JSON.stringify({ question: userMsg, competitorData, auditedCompanies })
      })

      if (!res.ok) {
        const errorBody = await res.json().catch(() => ({}))
        throw new Error(errorBody.error || "Advisor request failed")
      }

      const data = await res.json()
      setMessages(prev => [
        ...prev,
        {
          role: "advisor",
          content: data.answer,
          sources: data.sources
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
        <div className="w-full max-w-md rounded-2xl border border-border bg-card p-8 text-center space-y-5 shadow-sm">
          <div className="mx-auto h-12 w-12 rounded-xl border border-border bg-accent text-muted-foreground flex items-center justify-center">
            <Lock className="h-5 w-5" />
          </div>
          <div className="space-y-2">
            <h1 className="text-xl font-black tracking-tight text-foreground font-serif-header">
              Strategy Advisor Locked
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed font-semibold">
              The Strategy Advisor works from a completed competitor audit dossier. Run an audit first, then open the advisor from its report.
            </p>
          </div>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 rounded-lg font-black h-10 px-5 bg-primary text-primary-foreground border-2 border-primary/25 cursor-pointer text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>
        </div>
      </div>
    )
  }

  const selfComp = report.competitors.find(c => c.isSelf)

  return (
    <div className="flex flex-1 min-h-0 w-full">
      {/* Grounding Context Sidebar (desktop) */}
      <aside className="hidden lg:flex w-80 shrink-0 flex-col border-r border-border bg-card/40">
        <div className="p-5 border-b border-border space-y-4">
          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Info className="h-3.5 w-3.5 text-primary" />
            <span>Audit Grounding Context</span>
          </p>

          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-full border border-primary/30 bg-primary/10 text-primary font-serif-header font-black text-lg flex items-center justify-center shrink-0">
              {report.businessName[0]?.toUpperCase() || "A"}
            </div>
            <div className="min-w-0">
              <h2 className="font-black text-base text-foreground leading-tight tracking-tight font-serif-header truncate">
                {report.businessName}
              </h2>
              {report.website && (
                <span className="mt-1 inline-flex max-w-full items-center gap-1 text-[9px] font-bold text-primary uppercase tracking-widest bg-accent border border-border px-2 py-0.5 rounded">
                  <Globe className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">{report.website}</span>
                </span>
              )}
            </div>
          </div>

          {/* Status badges */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1.5 text-[9px] font-black uppercase tracking-widest text-green-700 dark:text-primary bg-accent border border-border px-2 py-0.5 rounded">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>Strategy Ready</span>
            </span>
            <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground bg-accent border border-border px-2 py-0.5 rounded">
              {report.scale || "startup"} Scale
            </span>
            {report.schemaType && (
              <span className="text-[9px] font-black uppercase tracking-widest text-muted-foreground bg-accent border border-border px-2 py-0.5 rounded">
                {report.schemaType === "local" ? "Local Schema" : "Website Schema"}
              </span>
            )}
          </div>

          {report.description && (
            <p className="text-[11px] text-muted-foreground leading-relaxed font-medium line-clamp-4">
              {report.description}
            </p>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3">
          <p className="text-[9px] font-black uppercase tracking-widest text-muted-foreground flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              <span>Competitors Grounded</span>
            </span>
            <span className="text-foreground">{report.competitors.length}</span>
          </p>

          {report.competitors.map((comp, idx) => (
            <div
              key={idx}
              className={`p-3 rounded-xl border transition-colors ${comp.isSelf ? "border-primary/40 bg-primary/[0.04] dark:bg-primary/[0.02]" : "border-border bg-card"}`}
            >
              <div className="flex items-center gap-2.5">
                <div className={`h-6 w-6 rounded-full border text-[10px] font-serif-header font-black flex items-center justify-center shrink-0 ${comp.isSelf ? "border-primary/40 bg-primary/10 text-primary" : "border-border bg-accent text-muted-foreground"}`}>
                  {comp.name[0]?.toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="text-xs font-black text-foreground truncate">{comp.name}</span>
                    {comp.isSelf && (
                      <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-primary/15 text-primary border border-primary/20 uppercase tracking-wide shrink-0">
                        Target
                      </span>
                    )}
                    {comp.insufficientData && (
                      <span className="text-[8px] font-bold px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-600 dark:text-amber-400 border border-amber-500/20 uppercase tracking-wide shrink-0">
                        Unreachable
                      </span>
                    )}
                  </div>
                  {comp.domain && (
                    <span className="text-[10px] font-mono text-muted-foreground block truncate mt-0.5">{comp.domain}</span>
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
        <header className="h-14 shrink-0 border-b border-border bg-card/90 backdrop-blur-md flex items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              aria-label="Back to audit report"
              className="h-9 w-9 shrink-0 rounded-xl border border-border/80 bg-background text-foreground hover:bg-accent hover:text-accent-foreground flex items-center justify-center transition-colors cursor-pointer"
            >
              <ArrowLeft className="h-4 w-4" />
            </Link>
            <div className="min-w-0 flex items-center gap-2.5">
              <div className="h-8 w-8 lg:hidden rounded-full border border-primary/30 bg-primary/10 text-primary font-serif-header font-black text-sm flex items-center justify-center shrink-0">
                {report.businessName[0]?.toUpperCase() || "A"}
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h1 className="text-sm font-black tracking-tight text-foreground truncate font-serif-header">
                    Strategy Advisor
                  </h1>
                  <span className="hidden sm:inline-flex items-center gap-1.5 text-[8px] font-black uppercase tracking-widest text-green-700 dark:text-primary bg-accent border border-border px-1.5 py-0.5 rounded shrink-0">
                    <span className="h-1 w-1 rounded-full bg-emerald-500 animate-pulse" />
                    <span>Strategy Ready</span>
                  </span>
                </div>
                <p className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider truncate flex items-center gap-1">
                  <MessageSquare className="h-2.5 w-2.5 text-primary shrink-0" />
                  <span className="truncate">{report.businessName}{report.website ? ` · ${report.website}` : ""}</span>
                </p>
              </div>
            </div>
          </div>

          <button
            onClick={resetChatForCurrentAudit}
            title="Reset Conversation"
            className="p-2 rounded-lg border border-border bg-card hover:bg-accent text-muted-foreground hover:text-foreground transition-colors cursor-pointer shrink-0 flex items-center gap-1.5"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden sm:inline text-[10px] font-black uppercase tracking-wider">Reset</span>
          </button>
        </header>

        {/* Messages Area */}
        <div className="flex-1 overflow-y-auto">
          <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            {messages.map((msg, i) => (
              <div
                key={i}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                {msg.role === "advisor" ? (
                  <div className="flex items-start gap-3 max-w-full w-full">
                    <div className="h-7 w-7 rounded-full border border-primary/30 bg-primary/10 text-primary font-serif-header font-black text-xs flex items-center justify-center shrink-0 mt-1">
                      {report.businessName[0]?.toUpperCase() || "A"}
                    </div>
                    <div className="bg-card border border-primary/20 rounded-2xl rounded-tl-sm p-5 flex-1 min-w-0 shadow-sm">
                      <FormattedMessageContent content={msg.content} />

                      {/* Citation / source tags */}
                      {msg.sources && msg.sources.length > 0 && (
                        <div className="mt-4 pt-3 border-t border-border/60">
                          <div className="text-[9px] font-black text-muted-foreground uppercase tracking-widest mb-2 flex items-center gap-1.5">
                            <ExternalLink className="h-3 w-3 text-primary" />
                            Sources ({msg.sources.length})
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {msg.sources.map((src, sidx) => (
                              <a
                                key={sidx}
                                href={src.uri}
                                target="_blank"
                                rel="noopener noreferrer"
                                title={src.title}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-accent border border-border text-[10px] font-bold text-foreground hover:text-primary hover:border-primary/40 transition-colors max-w-[280px] group"
                              >
                                <ExternalLink className="h-3 w-3 text-primary opacity-60 group-hover:opacity-100 shrink-0" />
                                <span className="truncate">{src.title}</span>
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-accent border border-border rounded-2xl rounded-br-sm p-4 max-w-[85%]">
                    <p className="text-sm text-foreground font-semibold leading-relaxed whitespace-pre-wrap">{msg.content}</p>
                  </div>
                )}
              </div>
            ))}

            {messages.length <= 1 && !isLoading && (
              <div className="pt-2 pb-4">
                <p className="text-[10px] font-black uppercase tracking-widest text-muted-foreground mb-2.5 flex items-center gap-1.5">
                  <Lightbulb className="h-3 w-3 text-primary" />
                  <span>Recommended Strategic Questions</span>
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {[
                    {
                      tag: "PRICING",
                      icon: TrendingUp,
                      text: `How should we position our pricing against our competitors?`
                    },
                    {
                      tag: "THREATS",
                      icon: ShieldAlert,
                      text: `What are the top vulnerabilities in our competitors' positioning?`
                    },
                    {
                      tag: "WHITESPACE",
                      icon: Target,
                      text: `Where is the biggest whitespace opportunity for ${report.businessName}?`
                    },
                    {
                      tag: "PITCH",
                      icon: PenTool,
                      text: `Draft a 1-paragraph elevator pitch that differentiates us.`
                    }
                  ].map((item, pidx) => {
                    const ItemIcon = item.icon
                    return (
                      <button
                        key={pidx}
                        type="button"
                        onClick={() => {
                          setInput(item.text)
                          setTimeout(() => inputRef.current?.focus(), 50)
                        }}
                        className="p-3 rounded-xl border border-border bg-card hover:bg-accent/70 hover:border-primary/40 text-left text-xs font-semibold text-foreground transition-all cursor-pointer shadow-sm group flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-[7.5px] font-mono font-extrabold uppercase px-1.5 py-0.5 rounded bg-accent border border-border text-muted-foreground group-hover:text-primary">
                            {item.tag}
                          </span>
                          <ItemIcon className="h-3.5 w-3.5 text-primary opacity-60 group-hover:opacity-100 group-hover:scale-110 transition-all" />
                        </div>
                        <div className="flex items-start gap-1.5">
                          <span className="leading-snug">{item.text}</span>
                        </div>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}

            {isLoading && (
              <div className="flex items-start gap-3">
                <div className="h-7 w-7 rounded-full border border-primary/30 bg-primary/10 text-primary font-serif-header font-black text-xs flex items-center justify-center shrink-0 mt-1">
                  {report.businessName[0]?.toUpperCase() || "A"}
                </div>
                <div className="bg-card border border-primary/20 rounded-2xl rounded-tl-sm p-5 shadow-sm">
                  <div className="text-primary font-mono text-xs font-bold animate-pulse flex items-center gap-1.5">
                    <span className="text-sm font-black">&gt;_</span>
                    <span>Advisor is analyzing live search signals &amp; audit matrix...</span>
                  </div>
                </div>
              </div>
            )}

            {error && (
              <div className="flex justify-center my-2">
                <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold px-4 py-2 rounded-lg">
                  {error}
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        {/* Input Area — fixed at the bottom of the section */}
        <div className="shrink-0 border-t border-border bg-card p-4">
          <form onSubmit={handleSubmit} className="max-w-3xl mx-auto relative flex items-center">
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={`Ask strategy for ${report.businessName}...`}
              className="w-full bg-input border border-border text-foreground text-sm font-medium rounded-lg p-3 pr-12 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-muted-foreground"
              disabled={isLoading}
            />
            <button
              type="submit"
              disabled={isLoading || !input.trim()}
              className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 bg-primary text-primary-foreground rounded-md flex items-center justify-center disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer transition-opacity"
            >
              <Send className="h-4 w-4 ml-0.5" />
            </button>
          </form>
          <p className="max-w-3xl mx-auto mt-2 text-[9px] font-bold uppercase tracking-widest text-muted-foreground/70 text-center flex items-center justify-center gap-1.5">
            <ShieldCheck className="h-3 w-3 text-primary" />
            <span>
              Grounded in the {report.competitors.length}-competitor audit dossier
              {selfComp ? ` for ${selfComp.name}` : ""} + live search
            </span>
          </p>
        </div>
      </section>
    </div>
  )
}
