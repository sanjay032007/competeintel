import { createHash } from "node:crypto";
import { ensureCompetitorBank, getCompetitorBankId, getHindsightClient } from "./client";

export type ExtractedSchemaType = "scraped" | "local";

export interface ExtractedCompetitorPayload {
  insufficientData?: boolean;
  reason?: string;
  pricing?: string;
  keyFeatures?: string[];
  positioning?: string;
  teamSignal?: string;
  productSummary?: string;
  category?: string;
  whatTheyOffer?: string[];
  serviceArea?: string;
  contactInfo?: string;
}

export interface RetainCompetitorInput {
  userId: string;
  workspaceKey: string;
  targetBusinessName?: string;
  competitorName: string;
  domain?: string;
  schemaType: ExtractedSchemaType;
  isSelf?: boolean;
  extracted: ExtractedCompetitorPayload;
  scrapedContent?: string;
  sourceUrls?: string[];
  observedAt?: string;
  timeoutMs?: number;
}

export interface RetainCompetitorResult {
  retained: boolean;
  skippedDuplicate?: boolean;
  reason: string;
  bankId?: string;
  documentId?: string;
  verificationStatus?: "verified" | "partial";
}

const recentObservationHashes = new Map<string, string>();
const MAX_RECENT_CACHE = 500;

const UNRELIABLE_PATTERNS = [
  /website unreachable/i,
  /returned no content/i,
  /not available\s*\(site unreachable\)/i,
  /api key not configured/i,
  /failed to extract/i,
];

const EMPTY_VALUE_PATTERNS = [
  /^not\s+publicly\s+listed(?:\s+on\s+website)?\.?$/i,
  /^not\s+specified(?:\s+on\s+page)?\.?$/i,
  /^not\s+available\.?$/i,
  /^not\s+found\.?$/i,
  /^n\/?a$/i,
  /^none$/i,
];

function isMeaningfulText(val?: string | null): boolean {
  if (!val || typeof val !== "string") return false;
  const trimmed = val.trim();
  if (trimmed.length < 3) return false;
  if (UNRELIABLE_PATTERNS.some((re) => re.test(trimmed))) return false;
  if (EMPTY_VALUE_PATTERNS.some((re) => re.test(trimmed))) return false;
  return true;
}

export function assessExtractionReliability(
  extracted: ExtractedCompetitorPayload,
  schemaType: ExtractedSchemaType
): { reliable: boolean; status: "verified" | "partial" | "unreliable"; reason?: string } {
  if (!extracted || extracted.insufficientData) {
    return { reliable: false, status: "unreliable", reason: "Insufficient or unreachable data" };
  }

  if (schemaType === "local") {
    const hasCategory = isMeaningfulText(extracted.category);
    const offers = (extracted.whatTheyOffer || []).filter((item) => isMeaningfulText(item));
    const hasServiceArea = isMeaningfulText(extracted.serviceArea);
    const hasContact = isMeaningfulText(extracted.contactInfo);

    if (!hasCategory || (offers.length === 0 && !hasServiceArea && !hasContact)) {
      return { reliable: false, status: "unreliable", reason: "No reliable local business fields extracted" };
    }

    const status = offers.length > 0 && hasServiceArea ? "verified" : "partial";
    return { reliable: true, status };
  }

  const hasPricing = isMeaningfulText(extracted.pricing);
  const features = (extracted.keyFeatures || []).filter((item) => isMeaningfulText(item));
  const hasPositioning = isMeaningfulText(extracted.positioning);
  const hasSummary = isMeaningfulText(extracted.productSummary);

  const signalCount = [hasPricing, features.length > 0, hasPositioning, hasSummary].filter(Boolean).length;
  if (signalCount === 0) {
    return { reliable: false, status: "unreliable", reason: "No reliable scraped fields extracted" };
  }

  const status = hasPricing && features.length > 0 && hasPositioning ? "verified" : "partial";
  return { reliable: true, status };
}

export function extractSourceUrls(
  scrapedContent?: string,
  domain?: string,
  explicitSourceUrls?: string[]
): string[] {
  const urls = new Set<string>();

  const addIfValid = (raw?: string) => {
    if (!raw || typeof raw !== "string") return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    try {
      const normalized = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(normalized);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") {
        urls.add(parsed.toString());
      }
    } catch {
      // Ignore malformed URL
    }
  };

  if (Array.isArray(explicitSourceUrls)) {
    explicitSourceUrls.forEach(addIfValid);
  }

  if (scrapedContent) {
    const headerMatches = scrapedContent.matchAll(/---\s*PAGE:\s*(https?:\/\/[^\s)]+)/gi);
    for (const match of headerMatches) {
      addIfValid(match[1]);
    }
  }

  if (urls.size === 0 && domain) {
    addIfValid(domain);
  }

  return Array.from(urls).slice(0, 10);
}

export function buildObservationHash(input: {
  competitorName: string;
  domain?: string;
  schemaType: ExtractedSchemaType;
  extracted: ExtractedCompetitorPayload;
  sourceUrls: string[];
}): string {
  const canonical = {
    competitorName: input.competitorName.trim().toLowerCase(),
    domain: (input.domain || "").trim().toLowerCase(),
    schemaType: input.schemaType,
    pricing: (input.extracted.pricing || "").trim(),
    keyFeatures: (input.extracted.keyFeatures || []).map((f) => f.trim()),
    positioning: (input.extracted.positioning || "").trim(),
    teamSignal: (input.extracted.teamSignal || "").trim(),
    productSummary: (input.extracted.productSummary || "").trim(),
    category: (input.extracted.category || "").trim(),
    whatTheyOffer: (input.extracted.whatTheyOffer || []).map((o) => o.trim()),
    serviceArea: (input.extracted.serviceArea || "").trim(),
    contactInfo: (input.extracted.contactInfo || "").trim(),
    sourceUrls: [...input.sourceUrls].sort(),
  };

  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex").slice(0, 16);
}

export function buildCompetitorDocumentId(
  competitorName: string,
  domain: string | undefined,
  schemaType: ExtractedSchemaType,
  observationHash: string
): string {
  const base = (domain || competitorName)
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 28) || "competitor";

  return `ci_obs_${base}_${schemaType}_${observationHash}`;
}

export function formatCompetitorObservation(params: {
  targetBusinessName?: string;
  competitorName: string;
  domain?: string;
  schemaType: ExtractedSchemaType;
  isSelf?: boolean;
  verificationStatus: "verified" | "partial";
  observedAt: string;
  sourceUrls: string[];
  observationHash: string;
  extracted: ExtractedCompetitorPayload;
}): string {
  const lines: string[] = [
    `COMPETITOR OBSERVATION SNAPSHOT`,
    `Target Business / Workspace: ${params.targetBusinessName || params.competitorName}`,
    `Observed Company: ${params.competitorName}${params.isSelf ? " (Target Business / Self)" : " (Competitor)"}`,
    `Domain: ${params.domain || "Not provided"}`,
    `Schema Type: ${params.schemaType}`,
    `Verification Status: ${params.verificationStatus.toUpperCase()}`,
    `Observation Date: ${params.observedAt}`,
    `Source URLs: ${params.sourceUrls.length > 0 ? params.sourceUrls.join(", ") : "None"}`,
    `Observation Hash: ${params.observationHash}`,
    ``,
  ];

  if (params.schemaType === "local") {
    lines.push(`Category: ${params.extracted.category || "Not specified"}`);
    lines.push(
      `Core Offerings: ${
        params.extracted.whatTheyOffer && params.extracted.whatTheyOffer.length > 0
          ? params.extracted.whatTheyOffer.join("; ")
          : "Not specified"
      }`
    );
    lines.push(`Service Area: ${params.extracted.serviceArea || "Not specified"}`);
    lines.push(`Contact Info: ${params.extracted.contactInfo || "Not specified"}`);
  } else {
    lines.push(`Pricing Plans & Prices: ${params.extracted.pricing || "Not publicly listed on website"}`);
    lines.push(
      `Product Features: ${
        params.extracted.keyFeatures && params.extracted.keyFeatures.length > 0
          ? params.extracted.keyFeatures.join("; ")
          : "Not publicly listed"
      }`
    );
    lines.push(`Product Positioning: ${params.extracted.positioning || "Not publicly listed"}`);
    if (params.extracted.productSummary) {
      lines.push(`Product Summary: ${params.extracted.productSummary}`);
    }
    if (params.extracted.teamSignal) {
      lines.push(`Scale / Team Signal: ${params.extracted.teamSignal}`);
    }
  }

  return lines.join("\n");
}

function cacheObservationHash(cacheKey: string, hash: string) {
  if (recentObservationHashes.size >= MAX_RECENT_CACHE) {
    const firstKey = recentObservationHashes.keys().next().value;
    if (firstKey) recentObservationHashes.delete(firstKey);
  }
  recentObservationHashes.set(cacheKey, hash);
}

/**
 * Retains a verified competitor observation into the user + workspace-isolated Hindsight bank.
 * Never throws; returns `{ retained: false }` if Hindsight is unavailable, unconfigured,
 * unreliable, or already retained with an identical hash.
 */
export async function retainCompetitorObservation(
  input: RetainCompetitorInput
): Promise<RetainCompetitorResult> {
  try {
    const client = getHindsightClient();
    if (!client) {
      return { retained: false, reason: "Hindsight is not configured" };
    }

    const reliability = assessExtractionReliability(input.extracted, input.schemaType);
    if (!reliability.reliable || reliability.status === "unreliable") {
      return {
        retained: false,
        reason: reliability.reason || "Extraction did not yield reliable competitor data",
      };
    }

    const bankId = getCompetitorBankId(input.userId, input.workspaceKey);
    const timeoutMs = input.timeoutMs ?? 6000;

    const bankReady = await ensureCompetitorBank(bankId, { timeoutMs });
    if (!bankReady) {
      return { retained: false, reason: "Failed to initialize Hindsight bank", bankId };
    }

    const sourceUrls = extractSourceUrls(input.scrapedContent, input.domain, input.sourceUrls);
    const observationHash = buildObservationHash({
      competitorName: input.competitorName,
      domain: input.domain,
      schemaType: input.schemaType,
      extracted: input.extracted,
      sourceUrls,
    });
    const documentId = buildCompetitorDocumentId(
      input.competitorName,
      input.domain,
      input.schemaType,
      observationHash
    );

    const cacheKey = `${bankId}::${documentId}`;
    if (recentObservationHashes.get(cacheKey) === observationHash) {
      return {
        retained: false,
        skippedDuplicate: true,
        reason: "Duplicate observation skipped (cached)",
        bankId,
        documentId,
        verificationStatus: reliability.status,
      };
    }

    // Check Hindsight document store to avoid retaining identical observations across restarts
    try {
      const existing = await client.getDocument(bankId, documentId, {
        signal: AbortSignal.timeout(Math.min(timeoutMs, 3000)),
      });
      if (existing) {
        cacheObservationHash(cacheKey, observationHash);
        return {
          retained: false,
          skippedDuplicate: true,
          reason: "Duplicate observation already exists in Hindsight",
          bankId,
          documentId,
          verificationStatus: reliability.status,
        };
      }
    } catch {
      // Document not found or check timed out -> proceed to retain
    }

    const observedAt = input.observedAt || new Date().toISOString();
    const content = formatCompetitorObservation({
      targetBusinessName: input.targetBusinessName,
      competitorName: input.competitorName,
      domain: input.domain,
      schemaType: input.schemaType,
      isSelf: input.isSelf,
      verificationStatus: reliability.status,
      observedAt,
      sourceUrls,
      observationHash,
      extracted: input.extracted,
    });

    const domainTag = (input.domain || input.competitorName)
      .toLowerCase()
      .replace(/^https?:\/\//, "")
      .replace(/[^a-z0-9.-]+/g, "-")
      .slice(0, 60);

    await client.retain(bankId, content, {
      timestamp: observedAt,
      context: `CompeteIntel ${input.schemaType} extraction for ${input.competitorName}`,
      documentId,
      updateMode: "replace",
      tags: [
        "competitor-observation",
        `schema:${input.schemaType}`,
        `status:${reliability.status}`,
        ...(domainTag ? [`company:${domainTag}`] : []),
      ],
      metadata: {
        competitorName: input.competitorName,
        domain: input.domain || "",
        workspaceKey: input.workspaceKey,
        schemaType: input.schemaType,
        verificationStatus: reliability.status,
        observedAt,
        sourceUrls: sourceUrls.join(","),
        observationHash,
      },
      entities: [
        { text: input.competitorName, type: input.isSelf ? "TARGET_BUSINESS" : "COMPETITOR" },
        ...(input.targetBusinessName && input.targetBusinessName !== input.competitorName
          ? [{ text: input.targetBusinessName, type: "TARGET_BUSINESS" }]
          : []),
      ],
      signal: AbortSignal.timeout(timeoutMs),
    });

    cacheObservationHash(cacheKey, observationHash);

    return {
      retained: true,
      reason: "Retained competitor observation",
      bankId,
      documentId,
      verificationStatus: reliability.status,
    };
  } catch (err: unknown) {
    console.warn(
      "[Hindsight Retain] Graceful fallback — failed to retain observation:",
      err instanceof Error ? err.message : err
    );
    return {
      retained: false,
      reason: "Hindsight retain failed gracefully",
    };
  }
}
