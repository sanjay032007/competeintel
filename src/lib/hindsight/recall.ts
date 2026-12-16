import { getCompetitorBankId, getHindsightClient } from "./client";

export interface HistoricalMemoryItem {
  id: string;
  text: string;
  type?: string | null;
  context?: string | null;
  occurredAt?: string | null;
  entities?: string[];
}

export interface RecallHistoricalContextInput {
  userId: string;
  workspaceKey: string;
  question: string;
  auditedCompanies?: string[];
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

/**
 * Formats recalled Hindsight memories and optional reflection synthesis into a clearly
 * labeled prompt block that stays strictly separated from current verified audit data.
 */
export function formatHistoricalMemoryContext(params: {
  memories: HistoricalMemoryItem[];
  reflectionSummary?: string;
}): string {
  const { memories, reflectionSummary } = params;
  if (memories.length === 0 && !reflectionSummary) {
    return "";
  }

  const lines: string[] = [
    `--- HISTORICAL COMPETITOR MEMORIES (Hindsight) ---`,
    `IMPORTANT: These are HISTORICAL observations from prior audits. Clearly distinguish historical observations (with their timeframe/dates) from current verified facts in the current audit report.`,
    ``,
  ];

  if (reflectionSummary) {
    lines.push(`HISTORICAL TREND SYNTHESIS (Hindsight Reflect):`);
    lines.push(reflectionSummary.trim());
    lines.push(``);
  }

  if (memories.length > 0) {
    lines.push(`RECALLED HISTORICAL OBSERVATIONS:`);
    memories.forEach((mem, idx) => {
      const dateLabel = mem.occurredAt ? ` | Date: ${mem.occurredAt}` : "";
      const typeLabel = mem.type ? ` | Type: ${mem.type}` : "";
      const entityLabel =
        mem.entities && mem.entities.length > 0 ? ` | Entities: ${mem.entities.join(", ")}` : "";
      lines.push(`${idx + 1}. [${mem.id}${dateLabel}${typeLabel}${entityLabel}] ${mem.text.trim()}`);
    });
  }

  return lines.join("\n");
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

    const memories: HistoricalMemoryItem[] = (recallRes.results || []).slice(0, 10).map((r) => ({
      id: r.id,
      text: r.text,
      type: r.type ?? null,
      context: r.context ?? null,
      occurredAt: r.occurred_start ?? null,
      entities: r.entities ?? undefined,
    }));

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
