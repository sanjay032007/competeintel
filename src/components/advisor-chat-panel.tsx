"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { X, Send, MessageSquare, ExternalLink, Lock, ShieldCheck, RotateCcw } from "lucide-react"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"

interface Message {
  role: "user" | "advisor"
  content: string
  sources?: { title: string; uri: string }[]
}

interface AdvisorChatPanelProps {
  report?: AuditReport | null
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
 * without pulling in heavy external dependencies while preserving Papercraft aesthetics.
 */
function FormattedMessageContent({ content }: { content: string }) {
  const lines = content.split("\n")

  return (
    <div className="space-y-2 text-foreground font-medium text-xs sm:text-sm leading-relaxed">
      {lines.map((line, idx) => {
        const trimmed = line.trim()
        if (!trimmed) {
          return <div key={idx} className="h-1.5" />
        }

        // Headers (### or ##)
        if (trimmed.startsWith("### ")) {
          return (
            <h4 key={idx} className="font-serif-header font-black text-sm text-foreground pt-1.5 border-b border-border/40 pb-0.5">
              {trimmed.replace(/^###\s+/, "")}
            </h4>
          )
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="font-serif-header font-black text-base text-foreground pt-2 border-b border-border/60 pb-1">
              {trimmed.replace(/^##\s+/, "")}
            </h3>
          )
        }

        // Bullet points (- or *)
        if (trimmed.startsWith("- ") || trimmed.startsWith("* ")) {
          const rawText = trimmed.replace(/^[-*]\s+/, "")
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="h-1.5 w-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
              <span>{parseInlineBold(rawText)}</span>
            </div>
          )
        }

        // Numbered list (e.g. 1. 2.)
        const numMatch = trimmed.match(/^(\d+)\.\s+(.*)$/)
        if (numMatch) {
          return (
            <div key={idx} className="flex items-start gap-2 pl-1">
              <span className="font-bold text-primary text-[11px] min-w-[14px] shrink-0">{numMatch[1]}.</span>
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

export function AdvisorChatPanel({ report }: AdvisorChatPanelProps) {
  const [isOpen, setIsOpen] = useState(false)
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
      setIsOpen(false)
    }
  }, [report, isAuditReady])

  // Scroll to bottom & focus input on open
  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" })
      setTimeout(() => inputRef.current?.focus(), 150)
    }
  }, [messages, isOpen])

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isOpen) {
        setIsOpen(false)
      }
    }
    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [isOpen])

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

  return (
    <>
      {/* Trigger Button - Active or Gated/Disabled */}
      <div className="fixed bottom-6 right-6 z-40">
        {isAuditReady && report ? (
          <button
            onClick={() => setIsOpen(true)}
            className="paper-button bg-card border border-border px-4 py-3 rounded-xl shadow-lg flex items-center gap-3 cursor-pointer hover:border-primary/50 transition-all group select-none"
            style={{
              boxShadow: "2px 3px 0px rgba(0, 0, 0, 0.15), 0px 10px 15px -3px rgba(0,0,0,0.1)"
            }}
          >
            <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center border border-primary/25 group-hover:scale-105 transition-transform shadow-inner">
              <MessageSquare className="h-4.5 w-4.5 stroke-[2.5]" />
            </div>
            <div className="flex flex-col items-start text-left">
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-black font-serif-header text-foreground leading-tight">Ask the Advisor</span>
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
              </div>
              <span className="text-[10px] uppercase font-bold tracking-widest text-primary">
                {report.businessName} · Strategy Ready
              </span>
            </div>
          </button>
        ) : (
          <div
            className="paper-button bg-card/60 border border-border/80 px-4 py-3 rounded-xl shadow-sm flex items-center gap-3 opacity-60 cursor-not-allowed select-none"
            title="Complete an audit to unlock Strategy Advisor"
          >
            <div className="h-9 w-9 rounded-full bg-muted text-muted-foreground flex items-center justify-center border border-border">
              <Lock className="h-4 w-4 stroke-[2]" />
            </div>
            <div className="flex flex-col items-start text-left">
              <span className="text-sm font-black font-serif-header text-muted-foreground leading-tight">Strategy Advisor</span>
              <span className="text-[9px] uppercase font-bold tracking-widest text-muted-foreground/80">
                Complete an audit to unlock
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Slide-over Panel (Only accessible when audit is ready) */}
      <AnimatePresence>
        {isOpen && isAuditReady && report && (
          <>
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsOpen(false)}
              className="fixed inset-0 bg-foreground/20 backdrop-blur-[1px] z-50"
            />

            {/* Panel */}
            <motion.div
              initial={{ x: "100%", opacity: 0.5 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0.5 }}
              transition={{ type: "spring", bounce: 0, duration: 0.4 }}
              className="fixed top-0 right-0 bottom-0 w-[460px] max-w-[94vw] bg-background border-l border-border z-50 flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="p-4 border-b border-border bg-card flex items-center justify-between z-10 paper-shadow relative">
                <div className="flex items-center gap-3">
                  {/* Monogram Avatar */}
                  <div className="h-10 w-10 rounded-lg border border-border bg-accent text-primary font-serif-header font-bold text-base flex items-center justify-center shrink-0 select-none shadow-sm">
                    {report.businessName[0]?.toUpperCase() || "A"}
                  </div>
                  <div>
                    <h2 className="font-serif-header font-black text-base text-foreground leading-tight">Strategy Advisor</h2>
                    <p className="text-[10px] font-bold uppercase tracking-widest text-primary flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3 inline" />
                      <span>{report.businessName} Audit Active</span>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    onClick={resetChatForCurrentAudit}
                    title="Reset Conversation"
                    className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <RotateCcw className="h-4 w-4" />
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    title="Close (Esc)"
                    className="p-2 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>
              </div>

              {/* Resolved Context Banner */}
              <div className="bg-secondary/40 border-b border-border/80 px-4 py-2 flex items-center justify-between text-[11px] font-medium text-secondary-foreground">
                <span className="truncate">
                  Target: <strong className="font-bold">{report.businessName}</strong> ({report.scale || "startup"})
                </span>
                <span className="text-[10px] font-bold text-muted-foreground shrink-0 ml-2 uppercase tracking-wide">
                  {report.competitors.length} Competitors Grounded
                </span>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-6 paper-grid relative">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`
                        relative max-w-[90%] p-4 text-xs sm:text-sm leading-relaxed paper-shadow
                        ${msg.role === "user" 
                          ? "bg-accent border border-border/80 folded-corner" 
                          : "bg-card border border-primary/20"
                        }
                      `}
                      style={{
                        borderRadius: msg.role === "user" ? "2px 2px 2px 8px" : "2px 8px 2px 2px"
                      }}
                    >
                      {/* Wax stamp for advisor messages */}
                      {msg.role === "advisor" && (
                        <div className="absolute -top-3 -left-3 h-6 w-6 rounded-full border border-dashed border-primary/60 bg-card text-primary font-serif-header font-black text-xs flex items-center justify-center shadow-sm shrink-0 select-none rotate-[12deg]">
                          {report.businessName[0]?.toUpperCase() || "A"}
                        </div>
                      )}
                      
                      {msg.role === "advisor" && (
                        <div className="absolute top-0 right-0 w-8 h-8 border-t-2 border-r-2 border-primary/20 rounded-tr-[8px]" />
                      )}

                      <FormattedMessageContent content={msg.content} />
                    </div>

                    {/* Sources "Clipped Receipt" */}
                    {msg.role === "advisor" && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 ml-4 w-[88%]">
                        <div className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mb-1.5 flex items-center gap-1">
                          <span className="w-4 border-t border-border/60"></span>
                          Sources ({msg.sources.length})
                        </div>
                        <div className="bg-card border-x border-b border-border border-t border-t-border/50 border-dashed p-2.5 rounded-b flex flex-col gap-1.5 shadow-sm paper-shadow relative before:absolute before:-top-[1px] before:left-0 before:right-0 before:h-[2px] before:bg-[repeating-linear-gradient(90deg,transparent,transparent_4px,var(--background)_4px,var(--background)_8px)]">
                          {msg.sources.map((src, sidx) => (
                            <a
                              key={sidx}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-[10px] text-foreground font-semibold hover:text-primary transition-colors flex items-start gap-1.5 group"
                            >
                              <ExternalLink className="h-3 w-3 mt-0.5 opacity-50 group-hover:opacity-100 shrink-0 text-primary" />
                              <span className="line-clamp-1 group-hover:underline">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                
                {isLoading && (
                  <div className="flex items-start">
                    <div className="max-w-[85%] p-4 text-sm bg-card border border-primary/20 paper-shadow rounded-sm relative">
                      <div className="absolute -top-3 -left-3 h-6 w-6 rounded-full border border-dashed border-primary/60 bg-card text-primary font-serif-header font-black text-xs flex items-center justify-center shadow-sm shrink-0 select-none rotate-[12deg]">
                        {report.businessName[0]?.toUpperCase() || "A"}
                      </div>
                      <div className="text-primary font-mono text-xs font-bold animate-pulse flex items-center gap-1.5">
                        <span className="text-sm font-black">&gt;_</span>
                        <span>Advisor is analyzing live search signals & audit matrix...</span>
                      </div>
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex justify-center my-4">
                    <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold px-4 py-2 rounded shadow-sm folded-corner">
                      {error}
                    </div>
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              <div className="p-4 border-t border-border bg-card z-10 paper-shadow-hover relative">
                <form onSubmit={handleSubmit} className="relative flex items-center">
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={`Ask strategy for ${report.businessName}...`}
                    className="w-full bg-input border border-border text-foreground text-sm font-medium rounded p-3 pr-12 focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all placeholder:text-muted-foreground"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={isLoading || !input.trim()}
                    className="absolute right-2 top-1/2 -translate-y-1/2 h-8 w-8 bg-primary text-primary-foreground rounded flex items-center justify-center paper-button disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
                  >
                    <Send className="h-4 w-4 ml-0.5" />
                  </button>
                </form>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  )
}
