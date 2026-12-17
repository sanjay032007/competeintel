import { getCompetitorBankId, getHindsightClient } from "./client";
import type { CompetitorSnapshot } from "./changes";

export interface HistoricalMemoryItem {
  id: string;
  documentId?: string;
  competitorName?: string;
  text: string;
  type?: string | null;
  context?: string | null;
  occurredAt?: string | null;
  sourceUrls?: string[];
  entities?: string[];
  relevance?: string;
}

export interface RecallHistoricalContextInput {
  userId: string;
  workspaceKey: string;
  question: string;
  auditedCompanies?: string[];
  knownSnapshots?: CompetitorSnapshot[];
  includeReflection?: boolean;
  timeoutMs?: number;
}

export interface RecalledHistoricalContext {
  bankId?: string;
  memories: HistoricalMemoryItem[];
  reflectionSummary?: string;
  formattedContext: string;
}

const EMPTY_RESULT: RecalledHistoricalContext = {
  memories: [],
  formattedContext: "",
};

const NO_MEMORIES_STORED_NOTICE = `--- HISTORICAL COMPETITOR MEMORIES (Hindsight) ---\nNO STORED HINDSIGHT MEMORIES FOUND FOR THIS WORKSPACE. Do not fabricate a historical timeline from external search results; explicitly state that no prior Hindsight memories exist when asked what you remember.`;

/**
 * Formats recalled Hindsight memories and optional reflection synthesis into a clearly
 * labeled prompt block that stays strictly separated from current verified audit data.
 */
export function formatHistoricalMemoryContext(params: {
  memories: HistoricalMemoryItem[];
  reflectionSummary?: string;
  bankId?: string;
}): string {
  const { memories, reflectionSummary, bankId } = params;
  if (memories.length === 0 && !reflectionSummary) {
    return bankId ? NO_MEMORIES_STORED_NOTICE : "";
  }

  const lines: string[] = [
    `--- HISTORICAL COMPETITOR MEMORIES (Hindsight) ---`,
    `IMPORTANT: These are ACTUAL stored Hindsight observations${bankId ? ` (bank: ${bankId})` : ""}. Observation timestamps indicate when CompeteIntel recorded the observation, NOT necessarily when the competitor originally launched or changed something. Clearly distinguish these historical records from current verified audit facts and from external web search.`,
    ``,
  ];

  if (reflectionSummary) {
    lines.push(`HISTORICAL TREND SYNTHESIS (Hindsight Reflect):`);
    lines.push(reflectionSummary.trim());
    lines.push(``);
  }

  if (memories.length > 0) {
    lines.push(`RECALLED HISTORICAL OBSERVATIONS: (cite exact Memory/Document ID, timestamp, competitor, and source URLs when referencing)`);
    memories.forEach((mem, idx) => {
      const idLabel = mem.documentId ? `${mem.id} / doc:${mem.documentId}` : mem.id;
      const compLabel = mem.competitorName ? ` | Competitor: ${mem.competitorName}` : "";
      const dateLabel = mem.occurredAt ? ` | Observation Recorded: ${mem.occurredAt}` : "";
      const typeLabel = mem.type ? ` | Type: ${mem.type}` : "";
      const srcLabel =
        mem.sourceUrls && mem.sourceUrls.length > 0
          ? ` | Source URLs: ${mem.sourceUrls.join(", ")}`
          : "";
      const entityLabel =
        mem.entities && mem.entities.length > 0 ? ` | Entities: ${mem.entities.join(", ")}` : "";
      lines.push(
        `${idx + 1}. [${idLabel}${compLabel}${dateLabel}${typeLabel}${srcLabel}${entityLabel}] ${mem.text.trim()}`
      );
    });
  }

  return lines.join("\n");
}

function enrichMemoryWithSnapshots(
  mem: HistoricalMemoryItem,
  snapshots?: CompetitorSnapshot[]
): HistoricalMemoryItem {
  if (!snapshots || snapshots.length === 0) return mem;

  const textLower = mem.text.toLowerCase();
  const matched = snapshots.find((s) => {
    const compMatch =
      textLower.includes(s.competitorName.toLowerCase()) ||
      mem.entities?.some((e) => e.toLowerCase() === s.competitorName.toLowerCase());
    if (!compMatch) return false;
    if (mem.occurredAt && s.observedAt) {
      return mem.occurredAt.slice(0, 10) === s.observedAt.slice(0, 10);
    }
    return true;
  }) || snapshots.find((s) => textLower.includes(s.competitorName.toLowerCase()));

  if (!matched) return mem;

  return {
    ...mem,
    documentId: mem.documentId || matched.documentId,
    competitorName: mem.competitorName || matched.competitorName,
    occurredAt: mem.occurredAt || matched.observedAt,
    sourceUrls:
      mem.sourceUrls && mem.sourceUrls.length > 0 ? mem.sourceUrls : matched.sourceUrls,
  };
}

/**
 * Recalls relevant competitor memories and optional historical reflection insights
 * from the tenant-isolated Hindsight bank. Fails open cleanly if Hindsight is unconfigured
 * or unavailable.
 */
export async function recallHistoricalContext(
  input: RecallHistoricalContextInput
): Promise<RecalledHistoricalContext> {
  try {
    const client = getHindsightClient();
    if (!client) {
      return EMPTY_RESULT;
    }

    const bankId = getCompetitorBankId(input.userId, input.workspaceKey);
    const timeoutMs = input.timeoutMs ?? 6000;

    const companiesHint =
      input.auditedCompanies && input.auditedCompanies.length > 0
        ? ` Competitors: ${input.auditedCompanies.slice(0, 6).join(", ")}.`
        : "";
    const recallQuery = `${input.question.trim()}${companiesHint}`.slice(0, 1000);

    const recallRes = await client.recall(bankId, recallQuery, {
      maxTokens: 2048,
      budget: "mid",
      preferObservations: true,
      includeEntities: true,
      signal: AbortSignal.timeout(timeoutMs),
    });

    let memories: HistoricalMemoryItem[] = (recallRes.results || []).slice(0, 10).map((r) =>
      enrichMemoryWithSnapshots(
        {
          id: r.id,
          text: r.text,
          type: r.type ?? null,
          context: r.context ?? null,
          occurredAt: r.occurred_start ?? null,
          entities: r.entities ?? undefined,
          relevance: "Semantic & temporal match from workspace memory bank",
        },
        input.knownSnapshots
      )
    );

    // If semantic recall returned 0 items but retained snapshots exist in the bank, surface them directly
    if (memories.length === 0 && input.knownSnapshots && input.knownSnapshots.length > 0) {
      memories = input.knownSnapshots.slice(-6).map((snap, idx) => ({
        id: snap.documentId || `snapshot_${idx + 1}`,
        documentId: snap.documentId,
        competitorName: snap.competitorName,
        text: [
          snap.pricing ? `Pricing: ${snap.pricing}` : null,
          snap.keyFeatures.length > 0 ? `Features: ${snap.keyFeatures.join(", ")}` : null,
          snap.positioning ? `Positioning: ${snap.positioning}` : null,
        ]
          .filter(Boolean)
          .join(" | "),
        type: "observation-snapshot",
        occurredAt: snap.observedAt,
        sourceUrls: snap.sourceUrls,
        entities: [snap.competitorName],
        relevance: "Stored workspace observation document",
      }));
    }

    let reflectionSummary: string | undefined;
    if (memories.length > 0 && input.includeReflection !== false) {
      try {
        const reflectQuery = `Summarize any historical pricing changes, feature additions or removals, and positioning shifts relevant to: "${input.question.trim()}".${companiesHint} Only cite observations stored in memory.`;
        const reflectRes = await client.reflect(bankId, reflectQuery, {
          budget: "low",
          context: `CompeteIntel strategy advisory for workspace ${input.workspaceKey}`,
          signal: AbortSignal.timeout(timeoutMs),
        });
        if (reflectRes.text && reflectRes.text.trim()) {
          reflectionSummary = reflectRes.text.trim();
        }
      } catch (reflectErr) {
        console.warn(
          "[Hindsight Recall] Reflect skipped (keeping recalled memories):",
          reflectErr instanceof Error ? reflectErr.message : reflectErr
        );
      }
    }

    const formattedContext = formatHistoricalMemoryContext({
      memories,
      reflectionSummary,
      bankId,
    });

    return {
      bankId,
      memories,
      reflectionSummary,
      formattedContext,
    };
  } catch (err) {
    console.warn(
      "[Hindsight Recall] Graceful fallback — unable to recall memories:",
      err instanceof Error ? err.message : err
    );
    return EMPTY_RESULT;
  }
}
