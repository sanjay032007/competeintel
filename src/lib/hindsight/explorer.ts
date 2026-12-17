import { getCompetitorBankId, getHindsightClient } from "./client";
import { parseRetainedObservationText } from "./changes";
import { sanitizeSourceUrlList } from "../sourceUrls";

export type ExplorerMemoryKind = "observation" | "change" | "feedback";

export interface MemoryExplorerRecord {
  id: string;
  kind: ExplorerMemoryKind;
  title: string;
  competitorName: string;
  summary: string;
  observedAt: string;
  sourceUrls: string[];
  verificationStatus: "verified" | "partial" | "user-preference";
  pricing?: string;
  features?: string[];
  positioning?: string;
  rating?: "helpful" | "not_helpful";
}

export interface ListWorkspaceMemoriesParams {
  userId: string;
  workspaceKey: string;
  competitor?: string;
  type?: "all" | ExplorerMemoryKind;
  dateFrom?: string;
  dateTo?: string;
  limit?: number;
  offset?: number;
  includeInsights?: boolean;
  timeoutMs?: number;
}

export interface ListWorkspaceMemoriesResult {
  available: boolean;
  bankId?: string;
  items: MemoryExplorerRecord[];
  total: number;
  limit: number;
  offset: number;
  hasMore: boolean;
  competitors: string[];
  insights?: string;
}

export function parseDocumentToExplorerRecord(
  docId: string,
  originalText: string,
  fallbackCreatedAt: string
): MemoryExplorerRecord | null {
  if (!originalText) return null;

  // 1. Retained competitor observation
  if (originalText.includes("COMPETITOR OBSERVATION SNAPSHOT")) {
    const snap = parseRetainedObservationText(originalText, fallbackCreatedAt, docId);
    if (!snap) return null;

    const parts: string[] = [];
    if (snap.pricing) parts.push(`Pricing: ${snap.pricing}`);
    if (snap.keyFeatures.length > 0) parts.push(`Features: ${snap.keyFeatures.join(", ")}`);
    if (snap.positioning) parts.push(`Positioning: ${snap.positioning}`);

    return {
      id: docId,
      kind: "observation",
      title: `${snap.competitorName} snapshot`,
      competitorName: snap.competitorName,
      summary: parts.join(" · ") || "Structured competitor observation",
      observedAt: snap.observedAt,
      sourceUrls: sanitizeSourceUrlList(snap.sourceUrls),
      verificationStatus: snap.verificationStatus === "partial" ? "partial" : "verified",
      pricing: snap.pricing,
      features: snap.keyFeatures,
      positioning: snap.positioning,
    };
  }

  // 2. Detected competitor change
  if (originalText.includes("DETECTED COMPETITOR CHANGE")) {
    const getLine = (prefix: string) => {
      const m = originalText.match(new RegExp(`^${prefix}:\\s*(.+)$`, "im"));
      return m ? m[1].trim() : "";
    };
    const competitorName = getLine("Competitor") || "Unknown";
    const category = getLine("Category") || "change";
    const prevVal = getLine("Previous Observed Value");
    const currVal = getLine("Current Observed Value");
    const observedAt = getLine("Current Observation Recorded") || fallbackCreatedAt;
    const currSources = getLine("Current Sources");
    const prevSources = getLine("Previous Sources");
    const sourceUrls = sanitizeSourceUrlList(
      [currSources, prevSources]
        .join(",")
        .split(",")
        .map((u) => u.trim())
    );
    const isPartial = /Verification Status:\s*PARTIAL/i.test(originalText);

    return {
      id: docId,
      kind: "change",
      title: `${competitorName} — ${category}`,
      competitorName,
      summary: `${prevVal} → ${currVal}`,
      observedAt,
      sourceUrls,
      verificationStatus: isPartial ? "partial" : "verified",
    };
  }

  // 3. User feedback on advisor recommendation
  if (originalText.includes("ADVISOR RECOMMENDATION FEEDBACK")) {
    const getLine = (prefix: string) => {
      const m = originalText.match(new RegExp(`^${prefix}:\\s*(.+)$`, "im"));
      return m ? m[1].trim() : "";
    };
    const competitorName = getLine("Competitor") || "General";
    const ratingRaw = getLine("Rating").toUpperCase();
    const rating: "helpful" | "not_helpful" =
      ratingRaw === "NOT HELPFUL" ? "not_helpful" : "helpful";
    const observedAt = getLine("Feedback Date") || fallbackCreatedAt;
    const explanation = getLine("User Correction / Explanation");
    const recSummary = getLine("Recommendation Summary");

    return {
      id: docId,
      kind: "feedback",
      title: `Feedback (${rating === "helpful" ? "Helpful" : "Not helpful"}) — ${competitorName}`,
      competitorName,
      summary: explanation || recSummary || "User feedback recorded",
      observedAt,
      sourceUrls: [],
      verificationStatus: "user-preference",
      rating,
    };
  }

  return null;
}

/**
 * Lists, filters, and paginates tenant-isolated memories for the Memory Explorer dashboard.
 * Fails open gracefully if Hindsight is unconfigured or unreachable.
 */
export async function listWorkspaceMemories(
  params: ListWorkspaceMemoriesParams
): Promise<ListWorkspaceMemoriesResult> {
  const limit = Math.min(Math.max(params.limit ?? 12, 1), 50);
  const offset = Math.max(params.offset ?? 0, 0);

  try {
    const client = getHindsightClient();
    if (!client) {
      return {
        available: false,
        items: [],
        total: 0,
        limit,
        offset,
        hasMore: false,
        competitors: [],
      };
    }

    const bankId = getCompetitorBankId(params.userId, params.workspaceKey);
    const timeoutMs = params.timeoutMs ?? 8000;

    let listRes;
    try {
      listRes = await client.listDocuments(bankId, {
        limit: 50,
        timeField: "created_at",
        signal: AbortSignal.timeout(timeoutMs),
      });
    } catch {
      // Bank may not exist yet for a new workspace
      return {
        available: true,
        bankId,
        items: [],
        total: 0,
        limit,
        offset,
        hasMore: false,
        competitors: [],
      };
    }

    const docItems = listRes.items || [];
    const fetchedDocs = await Promise.allSettled(
      docItems.slice(0, 40).map((item) =>
        client.getDocument(bankId, item.id, {
          signal: AbortSignal.timeout(Math.min(timeoutMs, 4000)),
        })
      )
    );

    const allRecords: MemoryExplorerRecord[] = [];
    fetchedDocs.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value?.original_text) {
        const record = parseDocumentToExplorerRecord(
          res.value.id,
          res.value.original_text,
          docItems[idx]?.created_at || new Date().toISOString()
        );
        if (record) allRecords.push(record);
      }
    });

    // Sort newest first
    allRecords.sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt));

    const competitors = Array.from(
      new Set(allRecords.map((r) => r.competitorName).filter(Boolean))
    ).sort();

    // Filter by competitor, type, and date window
    const filtered = allRecords.filter((rec) => {
      if (params.type && params.type !== "all" && rec.kind !== params.type) {
        return false;
      }
      if (
        params.competitor &&
        params.competitor !== "all" &&
        !rec.competitorName.toLowerCase().includes(params.competitor.toLowerCase())
      ) {
        return false;
      }
      const recTime = Date.parse(rec.observedAt);
      if (params.dateFrom) {
        const fromTime = Date.parse(params.dateFrom);
        if (Number.isFinite(fromTime) && Number.isFinite(recTime) && recTime < fromTime) {
          return false;
        }
      }
      if (params.dateTo) {
        const toTime = Date.parse(params.dateTo);
        if (Number.isFinite(toTime) && Number.isFinite(recTime) && recTime > toTime) {
          return false;
        }
      }
      return true;
    });

    const paged = filtered.slice(offset, offset + limit);

    let insights: string | undefined;
    if (params.includeInsights && allRecords.length > 0) {
      try {
        const reflectRes = await client.reflect(
          bankId,
          `Summarize the most important historical competitor patterns, pricing/feature trends, and user preferences for workspace "${params.workspaceKey}" in 3 concise bullet points.`,
          {
            budget: "low",
            signal: AbortSignal.timeout(Math.min(timeoutMs, 6000)),
          }
        );
        if (reflectRes.text?.trim()) {
          insights = reflectRes.text.trim();
        }
      } catch {
        // Optional insights fail open
      }
    }

    return {
      available: true,
      bankId,
      items: paged,
      total: filtered.length,
      limit,
      offset,
      hasMore: offset + paged.length < filtered.length,
      competitors,
      insights,
    };
  } catch (err) {
    console.warn(
      "[Hindsight Explorer] Failed to list workspace memories:",
      err instanceof Error ? err.message : err
    );
    return {
      available: false,
      items: [],
      total: 0,
      limit,
      offset,
      hasMore: false,
      competitors: [],
    };
  }
}
