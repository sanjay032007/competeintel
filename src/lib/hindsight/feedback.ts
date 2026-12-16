import { createHash } from "node:crypto";
import { ensureCompetitorBank, getCompetitorBankId, getHindsightClient } from "./client";

export type FeedbackRating = "helpful" | "not_helpful";

export interface RecommendationFeedbackInput {
  userId: string;
  workspaceKey: string;
  recommendationId: string;
  rating: FeedbackRating;
  explanation?: string;
  recommendationExcerpt?: string;
  question?: string;
  competitorName?: string;
  createdAt?: string;
  timeoutMs?: number;
}

export interface RetainFeedbackResult {
  retained: boolean;
  skippedDuplicate?: boolean;
  reason: string;
  bankId?: string;
  documentId?: string;
}

const recentFeedbackHashes = new Map<string, string>();
const MAX_FEEDBACK_CACHE = 300;

export function formatFeedbackDocument(params: {
  rating: FeedbackRating;
  explanation?: string;
  recommendationId: string;
  recommendationExcerpt?: string;
  question?: string;
  competitorName?: string;
  workspaceKey: string;
  createdAt: string;
}): string {
  return [
    `ADVISOR RECOMMENDATION FEEDBACK`,
    `Notice: User preference / correction only — NOT a verified competitor fact.`,
    `Workspace: ${params.workspaceKey}`,
    `Competitor: ${params.competitorName || "General"}`,
    `Rating: ${params.rating === "helpful" ? "HELPFUL" : "NOT HELPFUL"}`,
    `Feedback Date: ${params.createdAt}`,
    `Recommendation ID: ${params.recommendationId}`,
    params.question ? `User Question: ${params.question.slice(0, 300)}` : "",
    params.recommendationExcerpt
      ? `Recommendation Summary: ${params.recommendationExcerpt.slice(0, 500)}`
      : "",
    params.explanation?.trim()
      ? `User Correction / Explanation: ${params.explanation.trim().slice(0, 1000)}`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

/**
 * Retains explicit user feedback on an advisor recommendation into the
 * tenant-isolated Hindsight bank. Never throws; skips duplicate identical submissions.
 */
export async function retainAdvisorFeedback(
  input: RecommendationFeedbackInput
): Promise<RetainFeedbackResult> {
  try {
    const client = getHindsightClient();
    if (!client) {
      return { retained: false, reason: "Hindsight is not configured" };
    }

    const bankId = getCompetitorBankId(input.userId, input.workspaceKey);
    const timeoutMs = input.timeoutMs ?? 6000;
    const ready = await ensureCompetitorBank(bankId, { timeoutMs });
    if (!ready) {
      return { retained: false, reason: "Failed to initialize Hindsight bank", bankId };
    }

    const normalizedExplanation = (input.explanation || "").trim();
    const hash = createHash("sha256")
      .update(
        JSON.stringify({
          recommendationId: input.recommendationId.trim(),
          rating: input.rating,
          explanation: normalizedExplanation.toLowerCase(),
          competitorName: (input.competitorName || "").trim().toLowerCase(),
        })
      )
      .digest("hex")
      .slice(0, 16);

    const documentId = `ci_fb_${hash}`;
    const cacheKey = `${bankId}::${documentId}`;
    if (recentFeedbackHashes.get(cacheKey) === hash) {
      return {
        retained: false,
        skippedDuplicate: true,
        reason: "Duplicate feedback skipped (cached)",
        bankId,
        documentId,
      };
    }

    try {
      const existing = await client.getDocument(bankId, documentId, {
        signal: AbortSignal.timeout(Math.min(timeoutMs, 2500)),
      });
      if (existing) {
        recentFeedbackHashes.set(cacheKey, hash);
        return {
          retained: false,
          skippedDuplicate: true,
          reason: "Duplicate feedback already exists in Hindsight",
          bankId,
          documentId,
        };
      }
    } catch {
      // Not found -> proceed to retain
    }

    const createdAt = input.createdAt || new Date().toISOString();
    const content = formatFeedbackDocument({
      rating: input.rating,
      explanation: normalizedExplanation,
      recommendationId: input.recommendationId,
      recommendationExcerpt: input.recommendationExcerpt,
      question: input.question,
      competitorName: input.competitorName,
      workspaceKey: input.workspaceKey,
      createdAt,
    });

    const compTag = input.competitorName
      ? `company:${input.competitorName
          .toLowerCase()
          .replace(/[^a-z0-9.-]+/g, "-")
          .slice(0, 50)}`
      : undefined;

    await client.retain(bankId, content, {
      timestamp: createdAt,
      context: `User feedback (${input.rating}) on CompeteIntel strategy recommendation`,
      documentId,
      updateMode: "replace",
      tags: [
        "advisor-feedback",
        `rating:${input.rating}`,
        ...(compTag ? [compTag] : []),
      ],
      metadata: {
        type: "advisor-feedback",
        rating: input.rating,
        recommendationId: input.recommendationId,
        competitorName: input.competitorName || "",
        workspaceKey: input.workspaceKey,
        createdAt,
      },
      ...(input.competitorName
        ? { entities: [{ text: input.competitorName, type: "COMPETITOR" }] }
        : {}),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (recentFeedbackHashes.size >= MAX_FEEDBACK_CACHE) {
      const firstKey = recentFeedbackHashes.keys().next().value;
      if (firstKey) recentFeedbackHashes.delete(firstKey);
    }
    recentFeedbackHashes.set(cacheKey, hash);

    return {
      retained: true,
      reason: "Retained user feedback",
      bankId,
      documentId,
    };
  } catch (err) {
    console.warn(
      "[Hindsight Feedback] Failed to retain feedback (failing open):",
      err instanceof Error ? err.message : err
    );
    return { retained: false, reason: "Hindsight feedback retain failed gracefully" };
  }
}

/**
 * Recalls prior user feedback & corrections for the workspace so the advisor adapts
 * future recommendations without treating user preferences as verified competitor facts.
 */
export async function recallFeedbackContext(params: {
  userId: string;
  workspaceKey: string;
  question: string;
  competitors?: string[];
  timeoutMs?: number;
}): Promise<{ feedbackItems: string[]; formattedContext: string }> {
  try {
    const client = getHindsightClient();
    if (!client) {
      return { feedbackItems: [], formattedContext: "" };
    }

    const bankId = getCompetitorBankId(params.userId, params.workspaceKey);
    const timeoutMs = params.timeoutMs ?? 5000;
    const compHint =
      params.competitors && params.competitors.length > 0
        ? ` Related companies: ${params.competitors.slice(0, 5).join(", ")}.`
        : "";

    const res = await client.recall(
      bankId,
      `User feedback, corrections, and rejected or preferred recommendations for: ${params.question.slice(0, 300)}${compHint}`,
      {
        tags: ["advisor-feedback"],
        tagsMatch: "any_strict",
        maxTokens: 1024,
        budget: "low",
        signal: AbortSignal.timeout(timeoutMs),
      }
    );

    const feedbackItems = (res.results || [])
      .map((r) => r.text?.trim())
      .filter((t): t is string => Boolean(t))
      .slice(0, 6);

    if (feedbackItems.length === 0) {
      return { feedbackItems: [], formattedContext: "" };
    }

    const formattedContext = [
      `--- USER FEEDBACK & PREFERENCES (Hindsight) ---`,
      `IMPORTANT: These reflect prior user preferences and corrections, NOT verified competitor facts. Avoid repeating rejected recommendations and adapt advice accordingly.`,
      ...feedbackItems.map((item, idx) => `${idx + 1}. ${item}`),
    ].join("\n");

    return { feedbackItems, formattedContext };
  } catch (err) {
    console.warn(
      "[Hindsight Feedback] Recall skipped gracefully:",
      err instanceof Error ? err.message : err
    );
    return { feedbackItems: [], formattedContext: "" };
  }
}
