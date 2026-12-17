"use client"

import React, { useState } from "react"
import { ThumbsUp, ThumbsDown, Check, History } from "lucide-react"
import { sanitizeSourceUrlList } from "@/lib/sourceUrls"

export interface AdvisorMemoryInfluence {
  id: string
  documentId?: string
  competitorName?: string
  text: string
  occurredAt?: string | null
  sourceUrls?: string[]
  relevance?: string
}

export interface AdvisorDetectedChangePreview {
  competitorName: string
  category: string
  summary: string
}

interface AdvisorFeedbackBarProps {
  workspaceKey: string
  question?: string
  answer: string
  competitorName?: string
  recalledMemories?: AdvisorMemoryInfluence[]
  detectedChanges?: AdvisorDetectedChangePreview[]
}

export function AdvisorFeedbackBar({
  workspaceKey,
  question,
  answer,
  competitorName,
  recalledMemories,
  detectedChanges,
}: AdvisorFeedbackBarProps) {
  const [selectedRating, setSelectedRating] = useState<"helpful" | "not_helpful" | null>(null)
  const [explanation, setExplanation] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [showNoteInput, setShowNoteInput] = useState(false)
  const [showMemories, setShowMemories] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const recommendationId = React.useMemo(() => {
    const seed = `${workspaceKey}::${question || ""}::${answer.slice(0, 120)}`
    let hash = 0
    for (let i = 0; i < seed.length; i++) {
      hash = (hash * 31 + seed.charCodeAt(i)) | 0
    }
    return `rec_${Math.abs(hash).toString(36)}`
  }, [workspaceKey, question, answer])

  const submitFeedback = async (rating: "helpful" | "not_helpful", note?: string) => {
    setSubmitting(true)
    setErrorMsg(null)
    try {
      const res = await fetch("/api/hindsight/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceKey,
          targetBusinessName: workspaceKey,
          recommendationId,
          rating,
          explanation: note?.trim() || undefined,
          recommendationExcerpt: answer.slice(0, 500),
          question: question?.slice(0, 300),
          competitorName,
        }),
      })
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body.error || "Could not save feedback")
      }
      setSubmitted(true)
      setShowNoteInput(false)
    } catch (err: any) {
      setErrorMsg(err?.message || "Feedback failed")
    } finally {
      setSubmitting(false)
    }
  }

  const memCount = (recalledMemories?.length || 0) + (detectedChanges?.length || 0)

  return (
    <div className="mt-2 space-y-2 text-[11px] text-muted-foreground">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-1.5">
          {submitted ? (
            <span className="inline-flex items-center gap-1 text-foreground">
              <Check className="h-3 w-3 text-emerald-500" />
              <span>
                Feedback saved ({selectedRating === "helpful" ? "Helpful" : "Not helpful"})
              </span>
            </span>
          ) : (
            <>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSelectedRating("helpful")
                  setShowNoteInput(true)
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  selectedRating === "helpful"
                    ? "border-[#D95D39]/50 bg-[#D95D39]/10 text-foreground"
                    : "border-border/80 hover:border-[#D95D39]/40 hover:text-foreground"
                }`}
              >
                <ThumbsUp className="h-3 w-3" />
                <span>Helpful</span>
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => {
                  setSelectedRating("not_helpful")
                  setShowNoteInput(true)
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  selectedRating === "not_helpful"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border/80 hover:border-foreground/25 hover:text-foreground"
                }`}
              >
                <ThumbsDown className="h-3 w-3" />
                <span>Not helpful</span>
              </button>
            </>
          )}
        </div>

        {memCount > 0 && (
          <button
            type="button"
            onClick={() => setShowMemories(!showMemories)}
            className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border border-border/70 bg-muted/30 text-[10px] font-mono hover:text-foreground hover:border-[#C89B3C]/50 transition-colors cursor-pointer"
          >
            <History className="h-3 w-3 text-[#C89B3C]" />
            <span>
              {recalledMemories?.length || 0} memories · {detectedChanges?.length || 0} changes
            </span>
          </button>
        )}
      </div>

      {showNoteInput && selectedRating && !submitted && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submitFeedback(selectedRating, explanation)
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={explanation}
            onChange={(e) => setExplanation(e.target.value)}
            placeholder="Optional correction or explanation..."
            maxLength={500}
            className="flex-1 h-8 px-3 rounded-full border border-border bg-background text-foreground text-[11px] focus:outline-none focus:ring-2 focus:ring-[#D95D39]/15 focus:border-[#D95D39]/60"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-8 px-3.5 rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] text-[11px] font-medium cursor-pointer disabled:opacity-50 transition-colors"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </form>
      )}

      {errorMsg && <p className="text-[10px] text-destructive">{errorMsg}</p>}

      {showMemories && memCount > 0 && (
        <div className="p-3 rounded-xl border border-border/80 bg-muted/25 space-y-2 text-[11px]">
          {detectedChanges && detectedChanges.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-foreground">
                Detected Changes
              </div>
              {detectedChanges.map((chg, i) => (
                <div key={i} className="text-muted-foreground leading-snug">
                  • {chg.summary}
                </div>
              ))}
            </div>
          )}
          {recalledMemories && recalledMemories.length > 0 && (
            <div className="space-y-1">
              <div className="font-mono text-[10px] uppercase text-foreground">
                Recalled Observations
              </div>
              {recalledMemories.slice(0, 4).map((m, i) => (
                <div key={i} className="text-muted-foreground leading-snug space-y-0.5">
                  <div className="truncate">
                    • <span className="font-mono text-[10px] text-foreground">{m.documentId || m.id}</span>{" "}
                    {m.competitorName ? `(${m.competitorName}) ` : ""}
                    {m.occurredAt ? `[${m.occurredAt.slice(0, 10)}] ` : ""}
                    {m.text}
                  </div>
                  {(() => {
                    const cleanUrls = sanitizeSourceUrlList(m.sourceUrls);
                    if (cleanUrls.length === 0) return null;
                    return (
                      <div className="pl-3 text-[10px] font-mono text-muted-foreground/80 truncate">
                        Source: {cleanUrls.join(", ")}
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
