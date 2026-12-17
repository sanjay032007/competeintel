export interface CompanyAuditProvenance {
  name: string;
  isTarget: boolean;
  status: "verified" | "thin" | "unreachable";
  domain?: string;
  sourceUrls: string[];
  populatedFields: string[];
  missingFields: string[];
  sourceCoverage: string;
}

const MISSING_VALUE_RE =
  /^(?:not\s+publicly\s+listed(?:\s+on\s+website)?|not\s+specified(?:\s+on\s+page)?|not\s+available(?:\s*\(site\s+unreachable\))?|website\s+unreachable(?:\s+or\s+returned\s+no\s+content)?|not\s+found|not\s+provided|n\/?a|none)\.?$/i;

function hasPopulatedValue(val?: string): boolean {
  if (!val) return false;
  const trimmed = val.trim();
  if (trimmed.length < 2) return false;
  if (MISSING_VALUE_RE.test(trimmed)) return false;
  if (/website\s+unreachable/i.test(trimmed)) return false;
  return true;
}

/**
 * Deterministically inspects `competitorData` blocks and builds an exact provenance
 * and missing-fields inventory so the advisor never fabricates audit sources or gaps.
 */
export function extractAuditProvenance(competitorData?: string): CompanyAuditProvenance[] {
  if (!competitorData) return [];

  const results: CompanyAuditProvenance[] = [];
  const blockRegex =
    /\[(TARGET BUSINESS|COMPETITOR #\d+):\s*([^\]]+)\]([\s\S]*?)(?=(?:\[(?:TARGET BUSINESS|COMPETITOR #\d+):)|$)/gi;

  let match: RegExpExecArray | null;
  while ((match = blockRegex.exec(competitorData)) !== null) {
    const isTarget = match[1].toUpperCase() === "TARGET BUSINESS";
    const name = match[2].trim();
    const body = match[3] || "";
    if (!name) continue;

    const getField = (pattern: string) => {
      const m = body.match(new RegExp(`^\\s*[-*]?\\s*(?:${pattern}):\\s*(.+)$`, "im"));
      return m && m[1] ? m[1].trim() : "";
    };

    const isUnreachable = /Audit Status:\s*(?:INSUFFICIENT DATA|WEBSITE UNREACHABLE)/i.test(body);
    const isThin = /Audit Status:\s*(?:THIN DATA|LIMITED AUDIT DATA)/i.test(body);
    const status: "verified" | "thin" | "unreachable" = isUnreachable
      ? "unreachable"
      : isThin
      ? "thin"
      : "verified";

    const domainRaw = getField("Domain|Website");
    const domain = hasPopulatedValue(domainRaw) ? domainRaw : undefined;

    const sourcesRaw = getField("Source URLs|Sources|Source");
    const explicitUrls = sourcesRaw
      ? sourcesRaw
          .split(",")
          .map((u) => u.trim())
          .filter((u) => /^https?:\/\//i.test(u))
      : [];
    const sourceUrls =
      explicitUrls.length > 0
        ? explicitUrls
        : domain
        ? [`https://${domain.replace(/^https?:\/\//i, "")}`]
        : [];

    const isLocal = Boolean(getField("Category") || getField("What They Offer"));
    const fieldsToCheck: Array<{ label: string; value: string }> = isLocal
      ? [
          { label: "Category", value: getField("Category") },
          { label: "What They Offer", value: getField("What They Offer") },
          { label: "Service Area", value: getField("Service Area") },
          { label: "Contact Info", value: getField("Contact Info") },
        ]
      : [
          { label: "Product Summary", value: getField("Product Summary") },
          { label: "Pricing", value: getField("Pricing") },
          { label: "Key Features", value: getField("Key Features") },
          { label: "Positioning", value: getField("Positioning") },
          { label: "Team Signal", value: getField("Team Signal") },
        ];

    const populatedFields: string[] = [];
    const missingFields: string[] = [];

    for (const f of fieldsToCheck) {
      if (hasPopulatedValue(f.value)) {
        populatedFields.push(f.label);
      } else {
        missingFields.push(f.label);
      }
    }

    if (!domain && sourceUrls.length === 0) {
      missingFields.push("Source URL / Domain");
    }

    const sourceCoverage =
      status === "unreachable"
        ? "Unreachable — no page content extracted"
        : explicitUrls.length > 0
        ? `${explicitUrls.length} scraped page URL(s)`
        : domain
        ? `Domain-level reference only (https://${domain.replace(/^https?:\/\//i, "")}); exact subpage URLs not attached in report summary`
        : "No source URL recorded";

    results.push({
      name,
      isTarget,
      status,
      domain,
      sourceUrls,
      populatedFields,
      missingFields,
      sourceCoverage,
    });
  }

  return results;
}

export function formatAuditProvenanceInventory(competitorData?: string): string {
  const entries = extractAuditProvenance(competitorData);
  if (entries.length === 0) {
    return "";
  }

  const lines: string[] = [
    `--- AUDIT PROVENANCE & MISSING FIELDS INVENTORY ---`,
    `Use this exact inventory when asked which facts came from the audit, which source URLs back them, or what information is missing.`,
    ``,
  ];

  for (const entry of entries) {
    lines.push(
      `• ${entry.name} (${entry.isTarget ? "Target Business" : "Competitor"} | Status: ${entry.status.toUpperCase()})`
    );
    lines.push(`  - Source Coverage: ${entry.sourceCoverage}`);
    if (entry.sourceUrls.length > 0) {
      lines.push(`  - Audit Source URLs: ${entry.sourceUrls.join(", ")}`);
    }
    lines.push(
      `  - Extracted Fields: ${entry.populatedFields.length > 0 ? entry.populatedFields.join(", ") : "None"}`
    );
    lines.push(
      `  - Missing / Unlisted Fields: ${entry.missingFields.length > 0 ? entry.missingFields.join(", ") : "None (all core schema fields populated)"}`
    );
  }

  return lines.join("\n");
}
