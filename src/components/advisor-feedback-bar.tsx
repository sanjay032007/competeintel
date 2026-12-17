"use client"

import React, { useState } from "react"
import { ThumbsUp, ThumbsDown, Check, History } from "lucide-react"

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
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                  selectedRating === "helpful"
                    ? "border-foreground/30 bg-accent text-foreground"
                    : "border-border hover:border-foreground/20 hover:text-foreground"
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
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border transition-colors cursor-pointer ${
                  selectedRating === "not_helpful"
                    ? "border-destructive/40 bg-destructive/10 text-destructive"
                    : "border-border hover:border-foreground/20 hover:text-foreground"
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
            className="inline-flex items-center gap-1 text-[10px] font-mono hover:text-foreground transition-colors cursor-pointer"
          >
            <History className="h-3 w-3" />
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
            className="flex-1 h-7 px-2.5 rounded border border-border bg-background text-foreground text-[11px] focus:outline-none focus:ring-1 focus:ring-ring"
          />
          <button
            type="submit"
            disabled={submitting}
            className="h-7 px-2.5 rounded bg-primary text-primary-foreground text-[11px] font-medium cursor-pointer disabled:opacity-50"
          >
            {submitting ? "Saving..." : "Save"}
          </button>
        </form>
      )}

      {errorMsg && <p className="text-[10px] text-destructive">{errorMsg}</p>}

      {showMemories && memCount > 0 && (
        <div className="p-2.5 rounded-md border border-border bg-muted/30 space-y-1.5 text-[11px]">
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
                  {m.sourceUrls && m.sourceUrls.length > 0 && (
                    <div className="pl-3 text-[10px] font-mono text-muted-foreground/80 truncate">
                      Source: {m.sourceUrls.join(", ")}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}
