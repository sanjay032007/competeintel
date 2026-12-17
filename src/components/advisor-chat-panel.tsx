"use client"

import { useState, useRef, useEffect } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { X, Send, MessageSquare, ExternalLink, Lock, ShieldCheck, RotateCcw } from "lucide-react"
import { AuditReport, isCompetitorThinData } from "@/lib/mockData"
import { useAuth } from "@/lib/authContext"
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
            <h4 key={idx} className="font-semibold text-xs text-foreground pt-1.5 border-b border-border/40 pb-0.5">
              {trimmed.replace(/^###\s+/, "")}
            </h4>
          )
        }
        if (trimmed.startsWith("## ")) {
          return (
            <h3 key={idx} className="font-serif-header font-normal text-sm text-foreground pt-2 border-b border-border/60 pb-1">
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
              <span className="font-medium text-muted-foreground text-[11px] min-w-[14px] shrink-0">{numMatch[1]}.</span>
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

export function AdvisorChatPanel({ report }: AdvisorChatPanelProps) {
  const { user } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState("")
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const currentSessionKey = useRef<string | null>(null)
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
        } else {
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
    } else {
      currentSessionKey.current = null
      setMessages([])
      setIsOpen(false)
    }
  }, [report, isAuditReady, user?.id])

  // Persist conversation changes per report and user
  useEffect(() => {
    if (isAuditReady && report && messages.length > 0) {
      saveAdvisorMessages(report.id, report.businessName, user?.id, messages)
    }
  }, [messages, isAuditReady, report, user?.id])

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

  return (
    <>
      {/* Trigger Button - Active or Gated/Disabled */}
      <div className="fixed bottom-6 right-6 z-40">
        {isAuditReady && report ? (
          <button
            onClick={() => setIsOpen(true)}
            className="group bg-card border border-border/80 px-4 py-2.5 rounded-full shadow-lg flex items-center gap-2.5 cursor-pointer hover:border-[#D95D39]/50 active:scale-[0.98] transition-all duration-[120ms] ease-[cubic-bezier(0.22,1,0.36,1)] select-none focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          >
            <div className="h-7 w-7 rounded-full bg-[#D95D39]/10 text-[#D95D39] flex items-center justify-center border border-[#D95D39]/30 transition-transform duration-150 group-hover:scale-105">
              <MessageSquare className="h-3.5 w-3.5" />
            </div>
            <div className="flex flex-col items-start text-left pr-1">
              <span className="text-xs font-semibold text-foreground leading-tight group-hover:text-[#D95D39] transition-colors">Strategy advisor</span>
              <span className="text-[10px] text-muted-foreground">
                {report.businessName}
              </span>
            </div>
          </button>
        ) : (
          <div
            className="bg-card/60 border border-border/70 px-4 py-2.5 rounded-full shadow-xs flex items-center gap-2.5 opacity-65 cursor-not-allowed select-none"
            title="Complete an audit to unlock Strategy Advisor"
          >
            <div className="h-7 w-7 rounded-full bg-muted text-muted-foreground flex items-center justify-center border border-border">
              <Lock className="h-3.5 w-3.5" />
            </div>
            <div className="flex flex-col items-start text-left pr-1">
              <span className="text-xs font-semibold text-muted-foreground leading-tight">Strategy advisor</span>
              <span className="text-[10px] text-muted-foreground">
                Run an audit first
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
              className="fixed inset-0 bg-background/60 backdrop-blur-xs z-50"
            />

            {/* Panel */}
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Strategy advisor"
              initial={{ x: "100%", opacity: 0.5 }}
              animate={{ x: 0, opacity: 1 }}
              exit={{ x: "100%", opacity: 0.5 }}
              transition={{ type: "spring", bounce: 0, duration: 0.3 }}
              className="fixed top-0 right-0 bottom-0 w-[440px] max-w-[94vw] bg-card border-l border-border/80 z-50 flex flex-col shadow-2xl"
            >
              {/* Header */}
              <div className="p-4 border-b border-border/70 bg-card flex items-center justify-between z-10">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-full border border-[#D95D39]/30 bg-[#D95D39]/10 text-[#D95D39] font-serif-header text-sm flex items-center justify-center shrink-0">
                    {report.businessName[0]?.toUpperCase() || "A"}
                  </div>
                  <div>
                    <h2 className="font-serif-header font-normal text-base text-foreground leading-tight">Strategy advisor</h2>
                    <p className="text-xs text-muted-foreground">
                      {report.businessName}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={resetChatForCurrentAudit}
                    title="Reset conversation"
                    className="group h-7.5 w-7.5 rounded-full border border-border/60 bg-background/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all duration-120 active:scale-[0.96] cursor-pointer"
                  >
                    <RotateCcw className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:-rotate-90" />
                  </button>
                  <button
                    onClick={() => setIsOpen(false)}
                    title="Close"
                    className="group h-7.5 w-7.5 rounded-full border border-border/60 bg-background/60 flex items-center justify-center text-muted-foreground hover:text-foreground hover:border-foreground/30 transition-all duration-120 active:scale-[0.96] cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
                  </button>
                </div>
              </div>

              {/* Resolved Context Banner */}
              <div className="bg-muted/25 border-b border-border/70 px-4 py-2 flex items-center justify-between text-xs text-muted-foreground">
                <span className="truncate">
                  {report.businessName} ({report.scale || "startup"})
                </span>
                <span className="text-[11px] font-mono px-2 py-0.5 rounded-full border border-border/70 bg-background/70 shrink-0 ml-2">
                  {report.competitors.length} competitors
                </span>
              </div>

              {/* Messages Area */}
              <div className="flex-1 overflow-y-auto p-4 space-y-4">
                {messages.map((msg, i) => (
                  <div
                    key={i}
                    className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
                  >
                    <div
                      className={`
                        max-w-[90%] p-3.5 text-xs leading-relaxed rounded-2xl border
                        ${msg.role === "user" 
                          ? "bg-[#D95D39]/10 border-[#D95D39]/25 text-foreground" 
                          : "bg-background/90 border-border/80 text-foreground"
                        }
                      `}
                    >
                      <FormattedMessageContent content={msg.content} />
                    </div>

                    {/* Feedback & Recalled Memory Bar */}
                    {msg.role === "advisor" && i > 0 && report && (
                      <div className="w-[90%]">
                        <AdvisorFeedbackBar
                          workspaceKey={report.businessName}
                          question={msg.question}
                          answer={msg.content}
                          recalledMemories={msg.recalledMemories}
                          detectedChanges={msg.detectedChanges}
                        />
                      </div>
                    )}

                    {/* Sources links - plain neutral links */}
                    {msg.role === "advisor" && msg.sources && msg.sources.length > 0 && (
                      <div className="mt-2 text-xs text-muted-foreground space-y-1 w-[90%]">
                        <p className="font-medium text-foreground">Sources</p>
                        <div className="flex flex-wrap gap-x-3 gap-y-1">
                          {msg.sources.map((src, sidx) => (
                            <a
                              key={sidx}
                              href={src.uri}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="group text-[11px] text-muted-foreground hover:text-foreground underline underline-offset-2 transition-colors flex items-center gap-1"
                            >
                              <ExternalLink className="h-3 w-3 shrink-0 transition-transform duration-120 group-hover:translate-x-0.5" />
                              <span className="truncate max-w-[200px]">{src.title}</span>
                            </a>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
                
                {isLoading && (
                  <div className="flex items-start">
                    <div className="max-w-[85%] p-3 text-xs bg-background border border-border rounded-lg text-muted-foreground">
                      Thinking...
                    </div>
                  </div>
                )}

                {error && (
                  <div className="flex justify-center my-2">
                    <div className="bg-destructive/10 border border-destructive/20 text-destructive text-xs px-3 py-1.5 rounded-md">
                      {error}
                    </div>
                  </div>
                )}
                
                <div ref={messagesEndRef} />
              </div>

              {/* Input Area */}
              <div className="p-3.5 border-t border-border/70 bg-card">
                <form onSubmit={handleSubmit} className="relative flex items-center">
                  <input
                    ref={inputRef}
                    type="text"
                    value={input}
                    onChange={(e) => setInput(e.target.value)}
                    placeholder={`Ask strategy for ${report.businessName}...`}
                    className="w-full bg-background/90 border border-border text-foreground text-xs rounded-full px-4 py-2.5 pr-11 focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60 transition-colors placeholder:text-muted-foreground"
                    disabled={isLoading}
                  />
                  <button
                    type="submit"
                    disabled={isLoading || !input.trim()}
                    className="group absolute right-1.5 top-1/2 -translate-y-1/2 h-7 w-7 bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] rounded-full flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer active:scale-[0.96] transition-all duration-120"
                  >
                    <Send className="h-3 w-3 transition-transform duration-120 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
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
