import { createHash } from "node:crypto";
import { ensureCompetitorBank, getCompetitorBankId, getHindsightClient } from "./client";

export type ChangeCategory = "pricing" | "features" | "positioning";
export type ChangeType =
  | "price_increase"
  | "price_decrease"
  | "plan_change"
  | "feature_added"
  | "feature_removed"
  | "positioning_shift";

export interface CompetitorSnapshot {
  competitorName: string;
  domain?: string;
  observedAt: string;
  sourceUrls: string[];
  verificationStatus: "verified" | "partial" | "unreachable";
  pricing?: string;
  keyFeatures: string[];
  positioning?: string;
  documentId?: string;
}

export interface DetectedCompetitorChange {
  competitorName: string;
  category: ChangeCategory;
  changeType: ChangeType;
  previousValue: string;
  currentValue: string;
  previousObservedAt: string;
  currentObservedAt: string;
  previousSourceUrls: string[];
  currentSourceUrls: string[];
  confidence: "high" | "medium";
  verificationStatus: "verified" | "partial";
  summary: string;
}

const recentChangeHashes = new Map<string, string>();
const MAX_RECENT_CHANGE_CACHE = 300;

const UNRELIABLE_VALUE_RE =
  /^(?:not\s+publicly\s+listed(?:\s+on\s+website)?|pricing\s+not\s+captured(?:\s+from\s+website)?|not\s+specified(?:\s+on\s+page)?|not\s+available(?:\s*\(site\s+unreachable\))?|website\s+unreachable(?:\s+or\s+returned\s+no\s+content)?|not\s+found|n\/?a|none)\.?$/i;

function isReliableField(val?: string | null): boolean {
  if (!val || typeof val !== "string") return false;
  const trimmed = val.trim();
  if (trimmed.length < 3) return false;
  if (UNRELIABLE_VALUE_RE.test(trimmed)) return false;
  if (/website\s+unreachable/i.test(trimmed)) return false;
  return true;
}

function normalizeText(val: string): string {
  return val
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeFeatureKey(val: string): string {
  return normalizeText(val)
    .replace(/\b(the|a|an|and|or|for|with|of|to|in|on|our|their|includes?|including|support|supports|features?)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function featuresMatch(a: string, b: string): boolean {
  const ka = normalizeFeatureKey(a);
  const kb = normalizeFeatureKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  // Require strong token overlap to prevent minor wording diffs from looking like add/remove
  const tokensA = new Set(ka.split(" ").filter((t) => t.length >= 3));
  const tokensB = new Set(kb.split(" ").filter((t) => t.length >= 3));
  if (tokensA.size === 0 || tokensB.size === 0) return false;
  let shared = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) shared += 1;
  }
  const ratio = shared / Math.min(tokensA.size, tokensB.size);
  return ratio >= 0.8 && shared >= 2;
}

const MIN_DISTINCT_SNAPSHOT_MS = 1000; // Snapshots must be distinct (at least 1s apart)

function extractPrices(text: string): number[] {
  const matches = text.matchAll(/(?:\$|USD\s*|€|£)\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/gi);
  const nums: number[] = [];
  for (const m of matches) {
    const num = Number(m[1].replace(/,/g, ""));
    if (Number.isFinite(num) && num >= 0) {
      nums.push(num);
    }
  }
  return nums;
}

/**
 * Parses a Hindsight-retained `COMPETITOR OBSERVATION SNAPSHOT` document into a structured snapshot.
 */
export function parseRetainedObservationText(
  text: string,
  fallbackObservedAt?: string,
  documentId?: string
): CompetitorSnapshot | null {
  if (!text || !text.includes("COMPETITOR OBSERVATION SNAPSHOT")) {
    return null;
  }

  const getLine = (prefix: string): string => {
    const match = text.match(new RegExp(`^${prefix}:\\s*(.+)$`, "im"));
    return match ? match[1].trim() : "";
  };

  const rawCompany = getLine("Observed Company");
  const competitorName = rawCompany
    .replace(/\s*\((?:Target Business \/ Self|Competitor)\)\s*$/i, "")
    .trim();
  if (!competitorName) return null;

  const domainRaw = getLine("Domain");
  const domain = domainRaw && !/^not provided$/i.test(domainRaw) ? domainRaw : undefined;

  const observedAt = getLine("Observation Date") || fallbackObservedAt || new Date(0).toISOString();
  const statusRaw = getLine("Verification Status").toUpperCase();
  const verificationStatus: "verified" | "partial" | "unreachable" =
    statusRaw === "PARTIAL" ? "partial" : statusRaw === "UNREACHABLE" ? "unreachable" : "verified";

  const sourceRaw = getLine("Source URLs");
  const sourceUrls =
    sourceRaw && !/^none$/i.test(sourceRaw)
      ? sourceRaw
          .split(",")
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u))
      : [];

  const pricing = getLine("Pricing Plans & Prices");
  const featuresRaw = getLine("Product Features");
  const keyFeatures =
    featuresRaw && isReliableField(featuresRaw)
      ? featuresRaw
          .split(";")
          .map((f) => f.trim())
          .filter((f) => isReliableField(f))
      : [];
  const positioning = getLine("Product Positioning");

  return {
    competitorName,
    domain,
    observedAt,
    sourceUrls,
    verificationStatus,
    pricing: isReliableField(pricing) ? pricing : undefined,
    keyFeatures,
    positioning: isReliableField(positioning) ? positioning : undefined,
    documentId,
  };
}

/**
 * Parses `[TARGET BUSINESS: ...]` / `[COMPETITOR #N: ...]` audit context blocks into current snapshots.
 */
export function parseCurrentAuditSnapshots(
  competitorData?: string,
  observedAt = new Date().toISOString()
): CompetitorSnapshot[] {
  if (!competitorData) return [];

  const snapshots: CompetitorSnapshot[] = [];
  const blockRegex =
    /\[(?:TARGET BUSINESS|COMPETITOR #\d+):\s*([^\]]+)\]([\s\S]*?)(?=(?:\[(?:TARGET BUSINESS|COMPETITOR #\d+):)|$)/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(competitorData)) !== null) {
    const competitorName = match[1].trim();
    const body = match[2] || "";
    if (!competitorName) continue;

    const isUnreachable = /Audit Status:\s*(?:INSUFFICIENT DATA|WEBSITE UNREACHABLE)/i.test(body);
    const isThin = /Audit Status:\s*(?:THIN DATA|LIMITED AUDIT DATA)/i.test(body);

    const getField = (label: string) => {
      const m = body.match(new RegExp(`^\\s*[-*]?\\s*(?:${label}):\\s*(.+)$`, "im"));
      return m && m[1] ? m[1].trim() : "";
    };

    const domainRaw = getField("Website|Domain");
    const domain = domainRaw && !/^not provided$/i.test(domainRaw) ? domainRaw : undefined;
    const pricingRaw = getField("Pricing");
    const positioningRaw = getField("Positioning");
    const featuresRaw = getField("Key Features");
    const sourcesRaw = getField("Source URLs|Sources");

    const keyFeatures =
      featuresRaw && isReliableField(featuresRaw)
        ? featuresRaw
            .split(/;|,(?=\s*[A-Z])/)
            .map((f) => f.trim())
            .filter((f) => isReliableField(f))
        : [];

    const sourceUrls = sourcesRaw
      ? sourcesRaw
          .split(",")
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u))
      : domain
      ? [`https://${domain.replace(/^https?:\/\//i, "")}`]
      : [];

    snapshots.push({
      competitorName,
      domain,
      observedAt,
      sourceUrls,
      verificationStatus: isUnreachable ? "unreachable" : isThin ? "partial" : "verified",
      pricing: isReliableField(pricingRaw) ? pricingRaw : undefined,
      keyFeatures,
      positioning: isReliableField(positioningRaw) ? positioningRaw : undefined,
    });
  }

  return snapshots;
}

/**
 * Compares a current verified snapshot against chronologically ordered historical snapshots
 * for the same competitor, detecting reliable pricing, feature, and positioning changes.
 * Never treats missing, thin, or unreachable fields as a removed feature or price change.
 */
export function detectCompetitorChanges(
  current: CompetitorSnapshot,
  historicalSnapshots: CompetitorSnapshot[]
): DetectedCompetitorChange[] {
  if (current.verificationStatus === "unreachable") {
    return [];
  }

  const targetName = normalizeText(current.competitorName);
  const targetDomain = current.domain ? normalizeText(current.domain.replace(/^https?:\/\//, "")) : "";

  const matchingHistory = historicalSnapshots
    .filter((h) => {
      if (h.verificationStatus === "unreachable") return false;
      const hName = normalizeText(h.competitorName);
      const hDomain = h.domain ? normalizeText(h.domain.replace(/^https?:\/\//, "")) : "";
      const sameCompany = hName === targetName || (targetDomain && hDomain && targetDomain === hDomain);
      if (!sameCompany) return false;

      // Only compare strictly earlier, distinct observations (avoid same-run self-comparison)
      const hTime = Date.parse(h.observedAt);
      const cTime = Date.parse(current.observedAt);
      if (Number.isFinite(hTime) && Number.isFinite(cTime)) {
        return cTime - hTime >= MIN_DISTINCT_SNAPSHOT_MS;
      }
      return h.observedAt !== current.observedAt;
    })
    .sort((a, b) => Date.parse(b.observedAt) - Date.parse(a.observedAt)); // newest prior first

  if (matchingHistory.length === 0) {
    return [];
  }

  const changes: DetectedCompetitorChange[] = [];

  // 1. Pricing changes (compare against most recent reliable prior pricing)
  const priorPricingSnap = matchingHistory.find((h) => isReliableField(h.pricing));
  if (current.pricing && isReliableField(current.pricing) && priorPricingSnap?.pricing) {
    if (normalizeText(current.pricing) !== normalizeText(priorPricingSnap.pricing)) {
      const prevNums = extractPrices(priorPricingSnap.pricing);
      const currNums = extractPrices(current.pricing);

      let changeType: ChangeType = "plan_change";
      if (prevNums.length > 0 && currNums.length > 0) {
        const prevMin = Math.min(...prevNums);
        const currMin = Math.min(...currNums);
        if (currMin > prevMin) {
          changeType = "price_increase";
        } else if (currMin < prevMin) {
          changeType = "price_decrease";
        }
      }

      const confidence =
        current.verificationStatus === "verified" && priorPricingSnap.verificationStatus === "verified"
          ? "high"
          : "medium";

      changes.push({
        competitorName: current.competitorName,
        category: "pricing",
        changeType,
        previousValue: priorPricingSnap.pricing,
        currentValue: current.pricing,
        previousObservedAt: priorPricingSnap.observedAt,
        currentObservedAt: current.observedAt,
        previousSourceUrls: priorPricingSnap.sourceUrls,
        currentSourceUrls: current.sourceUrls,
        confidence,
        verificationStatus:
          current.verificationStatus === "verified" && priorPricingSnap.verificationStatus === "verified"
            ? "verified"
            : "partial",
        summary: `${current.competitorName} pricing changed from "${priorPricingSnap.pricing}" (observed ${priorPricingSnap.observedAt}) to "${current.pricing}" (observed ${current.observedAt}).`,
      });
    }
  }

  // 2. Feature additions & removals (only when BOTH observations have reliable features)
  const priorFeatureSnap = matchingHistory.find((h) => h.keyFeatures.length > 0);
  if (current.keyFeatures.length > 0 && priorFeatureSnap && priorFeatureSnap.keyFeatures.length > 0) {
    const added = current.keyFeatures.filter(
      (f) => !priorFeatureSnap.keyFeatures.some((pf) => featuresMatch(f, pf))
    );
    const removed = priorFeatureSnap.keyFeatures.filter(
      (pf) => !current.keyFeatures.some((f) => featuresMatch(pf, f))
    );

    const confidence =
      current.verificationStatus === "verified" && priorFeatureSnap.verificationStatus === "verified"
        ? "high"
        : "medium";
    const status =
      current.verificationStatus === "verified" && priorFeatureSnap.verificationStatus === "verified"
        ? "verified"
        : "partial";

    // Filter out any item that appears in BOTH added and removed after normalization
    const addedKeys = new Set(added.map(normalizeFeatureKey));
    const removedKeys = new Set(removed.map(normalizeFeatureKey));
    const cleanAdded = added.filter((f) => !removedKeys.has(normalizeFeatureKey(f)));
    const cleanRemoved = removed.filter((f) => !addedKeys.has(normalizeFeatureKey(f)));

    if (cleanAdded.length > 0) {
      changes.push({
        competitorName: current.competitorName,
        category: "features",
        changeType: "feature_added",
        previousValue: priorFeatureSnap.keyFeatures.join("; "),
        currentValue: cleanAdded.join("; "),
        previousObservedAt: priorFeatureSnap.observedAt,
        currentObservedAt: current.observedAt,
        previousSourceUrls: priorFeatureSnap.sourceUrls,
        currentSourceUrls: current.sourceUrls,
        confidence,
        verificationStatus: status,
        summary: `${current.competitorName} introduced new feature(s): ${cleanAdded.join(", ")} (not observed in ${priorFeatureSnap.observedAt} snapshot).`,
      });
    }

    if (cleanRemoved.length > 0) {
      changes.push({
        competitorName: current.competitorName,
        category: "features",
        changeType: "feature_removed",
        previousValue: cleanRemoved.join("; "),
        currentValue: current.keyFeatures.join("; "),
        previousObservedAt: priorFeatureSnap.observedAt,
        currentObservedAt: current.observedAt,
        previousSourceUrls: priorFeatureSnap.sourceUrls,
        currentSourceUrls: current.sourceUrls,
        confidence,
        verificationStatus: status,
        summary: `${current.competitorName} no longer listed feature(s) in current extraction: ${cleanRemoved.join(", ")} (previously observed ${priorFeatureSnap.observedAt}).`,
      });
    }
  }

  // 3. Positioning changes
  const priorPosSnap = matchingHistory.find((h) => isReliableField(h.positioning));
  if (current.positioning && isReliableField(current.positioning) && priorPosSnap?.positioning) {
    if (normalizeText(current.positioning) !== normalizeText(priorPosSnap.positioning)) {
      const confidence =
        current.verificationStatus === "verified" && priorPosSnap.verificationStatus === "verified"
          ? "high"
          : "medium";

      changes.push({
        competitorName: current.competitorName,
        category: "positioning",
        changeType: "positioning_shift",
        previousValue: priorPosSnap.positioning,
        currentValue: current.positioning,
        previousObservedAt: priorPosSnap.observedAt,
        currentObservedAt: current.observedAt,
        previousSourceUrls: priorPosSnap.sourceUrls,
        currentSourceUrls: current.sourceUrls,
        confidence,
        verificationStatus:
          current.verificationStatus === "verified" && priorPosSnap.verificationStatus === "verified"
            ? "verified"
            : "partial",
        summary: `${current.competitorName} positioning shifted from "${priorPosSnap.positioning}" (observed ${priorPosSnap.observedAt}) to "${current.positioning}" (observed ${current.observedAt}).`,
      });
    }
  }

  return changes;
}

/**
 * Fetches historical competitor observation snapshots from the tenant-isolated Hindsight bank.
 * Fails open gracefully (`[]`) if Hindsight is unconfigured or unavailable.
 */
export async function fetchHistoricalSnapshotsForWorkspace(params: {
  userId: string;
  workspaceKey: string;
  timeoutMs?: number;
}): Promise<CompetitorSnapshot[]> {
  try {
    const client = getHindsightClient();
    if (!client) return [];

    const bankId = getCompetitorBankId(params.userId, params.workspaceKey);
    const timeoutMs = params.timeoutMs ?? 6000;

    const listRes = await client.listDocuments(bankId, {
      tags: ["competitor-observation"],
      tagsMatch: "any",
      limit: 20,
      timeField: "created_at",
      signal: AbortSignal.timeout(timeoutMs),
    });

    const items = listRes.items || [];
    if (items.length === 0) return [];

    const docResults = await Promise.allSettled(
      items.slice(0, 12).map((item) =>
        client.getDocument(bankId, item.id, {
          signal: AbortSignal.timeout(Math.min(timeoutMs, 4000)),
        })
      )
    );

    const snapshots: CompetitorSnapshot[] = [];
    docResults.forEach((res, idx) => {
      if (res.status === "fulfilled" && res.value?.original_text) {
        const parsed = parseRetainedObservationText(
          res.value.original_text,
          items[idx]?.created_at,
          res.value.id
        );
        if (parsed) snapshots.push(parsed);
      }
    });

    return snapshots.sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  } catch (err) {
    console.warn(
      "[Hindsight Changes] Unable to fetch historical snapshots (failing open):",
      err instanceof Error ? err.message : err
    );
    return [];
  }
}

/**
 * Retains verified detected changes back into Hindsight without duplicating identical diffs.
 */
export async function retainDetectedChanges(params: {
  userId: string;
  workspaceKey: string;
  changes: DetectedCompetitorChange[];
  timeoutMs?: number;
}): Promise<number> {
  if (params.changes.length === 0) return 0;

  try {
    const client = getHindsightClient();
    if (!client) return 0;

    const bankId = getCompetitorBankId(params.userId, params.workspaceKey);
    const timeoutMs = params.timeoutMs ?? 6000;
    const ready = await ensureCompetitorBank(bankId, { timeoutMs });
    if (!ready) return 0;

    let retainedCount = 0;

    for (const chg of params.changes.slice(0, 6)) {
      const hash = createHash("sha256")
        .update(
          JSON.stringify({
            competitorName: chg.competitorName.toLowerCase(),
            category: chg.category,
            changeType: chg.changeType,
            previousValue: normalizeText(chg.previousValue),
            currentValue: normalizeText(chg.currentValue),
            previousObservedAt: chg.previousObservedAt,
          })
        )
        .digest("hex")
        .slice(0, 16);

      const documentId = `ci_chg_${hash}`;
      const cacheKey = `${bankId}::${documentId}`;
      if (recentChangeHashes.get(cacheKey) === hash) {
        continue;
      }

      try {
        const existing = await client.getDocument(bankId, documentId, {
          signal: AbortSignal.timeout(Math.min(timeoutMs, 2500)),
        });
        if (existing) {
          recentChangeHashes.set(cacheKey, hash);
          continue;
        }
      } catch {
        // Not found -> proceed to retain
      }

      const content = [
        `DETECTED COMPETITOR CHANGE`,
        `Competitor: ${chg.competitorName}`,
        `Category: ${chg.category} (${chg.changeType})`,
        `Previous Observed Value: ${chg.previousValue}`,
        `Current Observed Value: ${chg.currentValue}`,
        `Previous Observation Recorded: ${chg.previousObservedAt}`,
        `Current Observation Recorded: ${chg.currentObservedAt}`,
        `Previous Sources: ${chg.previousSourceUrls.join(", ") || "None"}`,
        `Current Sources: ${chg.currentSourceUrls.join(", ") || "None"}`,
        `Confidence: ${chg.confidence.toUpperCase()} | Verification Status: ${chg.verificationStatus.toUpperCase()}`,
        `Note: Dates reflect when observations were recorded, not necessarily when the competitor published the change.`,
      ].join("\n");

      await client.retain(bankId, content, {
        timestamp: chg.currentObservedAt,
        context: `CompeteIntel change detection for ${chg.competitorName}`,
        documentId,
        updateMode: "replace",
        tags: ["competitor-change", `category:${chg.category}`, `type:${chg.changeType}`],
        metadata: {
          competitorName: chg.competitorName,
          category: chg.category,
          changeType: chg.changeType,
          previousObservedAt: chg.previousObservedAt,
          currentObservedAt: chg.currentObservedAt,
          confidence: chg.confidence,
        },
        signal: AbortSignal.timeout(timeoutMs),
      });

      if (recentChangeHashes.size >= MAX_RECENT_CHANGE_CACHE) {
        const firstKey = recentChangeHashes.keys().next().value;
        if (firstKey) recentChangeHashes.delete(firstKey);
      }
      recentChangeHashes.set(cacheKey, hash);
      retainedCount++;
    }

    return retainedCount;
  } catch (err) {
    console.warn(
      "[Hindsight Changes] Failed to retain detected changes:",
      err instanceof Error ? err.message : err
    );
    return 0;
  }
}

export function formatDetectedChangesContext(changes: DetectedCompetitorChange[]): string {
  if (!changes || changes.length === 0) {
    return "";
  }

  const lines: string[] = [
    `--- DETECTED COMPETITOR CHANGES (Current Audit vs. Prior Observations) ---`,
    `NOTE: Observation timestamps below reflect when CompeteIntel recorded each snapshot, not necessarily the exact date the competitor launched the change.`,
    ``,
  ];

  changes.forEach((c, idx) => {
    lines.push(
      `${idx + 1}. [${c.competitorName} | ${c.category.toUpperCase()} | ${c.changeType} | Confidence: ${c.confidence} | Status: ${c.verificationStatus}]`
    );
    lines.push(`   - Previous (observed ${c.previousObservedAt}): ${c.previousValue}`);
    lines.push(`   - Current (observed ${c.currentObservedAt}): ${c.currentValue}`);
    if (c.previousSourceUrls.length > 0 || c.currentSourceUrls.length > 0) {
      lines.push(
        `   - Sources: prev=[${c.previousSourceUrls.join(", ") || "none"}] curr=[${c.currentSourceUrls.join(", ") || "none"}]`
      );
    }
  });

  return lines.join("\n");
}
