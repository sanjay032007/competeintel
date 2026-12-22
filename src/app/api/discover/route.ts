import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rateLimit";
import { searchWeb } from "@/lib/tavilySearch";
import { z } from "zod";

const DiscoverSchema = z.object({
  businessName: z.string().max(200).optional().default(""),
  website: z.string().max(250).optional().default(""),
  niche: z.string().min(1).max(300),
  scale: z.string().min(1).max(100),
  location: z.string().max(300).optional().default(""),
});

interface CandidateCompetitor {
  name: string;
  domain: string;
  reason: string;
  address?: string;
  lat?: number;
  lng?: number;
  sources: Set<"gemini" | "tavily">;
  relevanceScore: number;
}

const EXCLUDED_DOMAINS = new Set([
  "g2.com",
  "capterra.com",
  "trustradius.com",
  "softwareadvice.com",
  "getapp.com",
  "producthunt.com",
  "reddit.com",
  "quora.com",
  "youtube.com",
  "wikipedia.org",
  "linkedin.com",
  "glassdoor.com",
  "indeed.com",
  "crunchbase.com",
  "forbes.com",
  "techcrunch.com",
  "medium.com",
  "substack.com",
  "x.com",
  "twitter.com",
  "facebook.com",
  "instagram.com",
  "tiktok.com",
  "pinterest.com",
  "amazon.com",
  "yelp.com",
  "tripadvisor.com",
  "alternativeto.net",
  "saasworthy.com",
  "sourceforge.net",
  "zapier.com",
  "pcmag.com",
  "zdnet.com",
  "theverge.com",
  "businessinsider.com",
]);

function normalizeDomain(raw: string): string {
  if (!raw) return "";
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, "")
    .replace(/^www\./, "")
    .replace(/[/?#].*$/, "");
  if (!cleaned || !cleaned.includes(".") || cleaned.includes(" ")) return "";
  return cleaned;
}

function isExcludedDomain(domain: string): boolean {
  if (!domain) return true;
  for (const blocked of EXCLUDED_DOMAINS) {
    if (domain === blocked || domain.endsWith(`.${blocked}`)) {
      return true;
    }
  }
  return false;
}

function extractKeywords(text: string): string[] {
  const stop = new Set([
    "the", "and", "for", "with", "that", "this", "from", "your", "their", "about",
    "platform", "company", "business", "service", "services", "solution", "solutions",
    "software", "online", "best", "top", "alternatives", "competitors", "like",
  ]);
  return Array.from(
    new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s]+/g, " ")
        .split(/\s+/)
        .filter((w) => w.length >= 3 && !stop.has(w))
    )
  );
}

function scoreCandidate(
  candidate: CandidateCompetitor,
  targetName: string,
  nicheKeywords: string[],
  scale: string,
  location: string
): number {
  let score = 40; // Base score for verified non-directory candidate
  const haystack = `${candidate.name} ${candidate.domain} ${candidate.reason} ${candidate.address || ""}`.toLowerCase();

  // Multi-source corroboration bonus
  if (candidate.sources.has("gemini") && candidate.sources.has("tavily")) {
    score += 25;
  } else if (candidate.sources.has("gemini")) {
    score += 10;
  }

  // Keyword overlap against resolved target niche
  let keywordHits = 0;
  for (const kw of nicheKeywords) {
    if (haystack.includes(kw)) keywordHits += 1;
  }
  if (nicheKeywords.length > 0) {
    score += Math.min(25, Math.round((keywordHits / Math.min(nicheKeywords.length, 5)) * 25));
  }

  // Scale / local geography alignment
  const isLocal = scale === "local" || scale === "regional";
  if (isLocal && location) {
    const locTokens = extractKeywords(location);
    if (locTokens.some((tok) => haystack.includes(tok))) {
      score += 10;
    }
  } else if (scale && haystack.includes(scale.toLowerCase())) {
    score += 5;
  }

  // Penalty for generic listicle/article-like names
  if (/^\d+\s+best|^top\s+\d+|alternatives?\s+to|vs\./i.test(candidate.name)) {
    score -= 35;
  }
  // Never score target itself
  if (targetName && candidate.name.toLowerCase() === targetName.toLowerCase()) {
    score -= 100;
  }

  return Math.max(0, Math.min(100, score));
}

function isSameAsTarget(name: string, domain: string, targetName: string, targetDomain: string): boolean {
  const n = name.trim().toLowerCase();
  const tn = targetName.trim().toLowerCase();
  if (targetDomain && (domain === targetDomain || domain.endsWith(`.${targetDomain}`))) {
    return true;
  }
  if (tn && n && (n === tn || (tn.length >= 4 && n.startsWith(`${tn} `)))) {
    return true;
  }
  return false;
}

export async function POST(req: NextRequest) {
  try {
    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userId = user?.id || null;
    } catch {}

    // Per-user rate limit when signed in so multiple users on the same Wi-Fi don't block each other
    const identifier = getRateLimitIdentifier(req, userId);
    const limit = await checkRateLimit(`discover:${identifier}`, 30, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many competitor discovery requests. Please try again shortly." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = DiscoverSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid parameters for competitor discovery", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { businessName, website, niche, scale, location } = parsed.data;
    const targetDomain = normalizeDomain(website || "");
    const isLocal = scale === "local" || scale === "regional";
    const geoContext = isLocal && location ? `in or near ${location}` : "globally";
    const nicheKeywords = extractKeywords(niche);

    const candidatesMap = new Map<string, CandidateCompetitor>();

    const upsertCandidate = (
      raw: { name?: string; domain?: string; reason?: string; address?: string; lat?: number; lng?: number },
      source: "gemini" | "tavily"
    ) => {
      const domain = normalizeDomain(raw.domain || "");
      const name = (raw.name || "").trim();
      if (!domain || !name) return;
      if (isExcludedDomain(domain)) return;
      if (isSameAsTarget(name, domain, businessName, targetDomain)) return;

      const existing = candidatesMap.get(domain);
      if (existing) {
        existing.sources.add(source);
        if (!existing.reason && raw.reason) existing.reason = raw.reason;
        if (!existing.address && raw.address) existing.address = raw.address;
        if (existing.lat == null && typeof raw.lat === "number") existing.lat = raw.lat;
        if (existing.lng == null && typeof raw.lng === "number") existing.lng = raw.lng;
      } else {
        candidatesMap.set(domain, {
          name,
          domain,
          reason: (raw.reason || `Direct ${niche} competitor`).trim(),
          address: raw.address || "",
          lat: typeof raw.lat === "number" ? raw.lat : undefined,
          lng: typeof raw.lng === "number" ? raw.lng : undefined,
          sources: new Set([source]),
          relevanceScore: 0,
        });
      }
    };

    // 1. Primary discovery: Gemini with Google Search Grounding
    const hasGeminiKey =
      !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";

    if (hasGeminiKey) {
      try {
        const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
        const prompt = `
Find 5 to 7 real, direct, active competitors for "${businessName || "the target business"}"${targetDomain ? ` (${targetDomain})` : ""}.

CRITICAL MATCHING CRITERIA:
1. NICHE: Exact match to "${niche}". Do NOT return broad category giants unless they directly compete in this exact niche.
2. SCALE: Similar "${scale}" scale.
3. GEOGRAPHY: Operating ${geoContext}.
4. EXCLUDE: Review sites (G2, Capterra, TrustRadius), directories, Reddit, Wikipedia, news articles, blogs, and "${businessName || targetDomain}" itself.

Return STRICT JSON only inside a \`\`\`json code block:
{
  "competitors": [
    {
      "name": "string",
      "domain": "example.com",
      "reason": "1 concise sentence explaining why they directly compete on product, pricing, and audience",
      "address": "string",
      "lat": 0,
      "lng": 0
    }
  ]
}`;
        const response = await generateContentWithModelFallback(
          ai,
          {
            contents: prompt,
            config: { tools: [{ googleSearch: {} }] },
          },
          { attemptTimeoutMs: 7000, totalTimeoutMs: 20000 }
        );

        const text = response.text ? response.text.trim() : "";
        const markdownMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
        let cleanJson = markdownMatch ? markdownMatch[1] : text;
        if (!markdownMatch) {
          const firstOpen = text.indexOf("{");
          const lastClose = text.lastIndexOf("}");
          if (firstOpen !== -1 && lastClose > firstOpen) {
            cleanJson = text.slice(firstOpen, lastClose + 1);
          }
        }
        const parsedData = JSON.parse(cleanJson.trim());
        if (parsedData && Array.isArray(parsedData.competitors)) {
          for (const c of parsedData.competitors) {
            upsertCandidate(c, "gemini");
          }
        }
      } catch (err: any) {
        console.warn("[/api/discover] Gemini grounding failed, falling back to Tavily:", err?.message || err);
      }
    }

    // 2. Automatic fallback / corroboration: Tavily search if Gemini returned fewer than 4 clean rivals
    if (candidatesMap.size < 4 && process.env.TAVILY_API_KEY) {
      try {
        const query = businessName
          ? `top direct competitors alternatives to "${businessName}" ${niche} ${isLocal ? location : ""}`.trim()
          : `best ${niche} companies competitors ${isLocal ? location : ""}`.trim();
        const tavilyRes = await searchWeb(query);
        if (tavilyRes?.sources?.length) {
          for (const src of tavilyRes.sources) {
            const d = normalizeDomain(src.uri || "");
            if (!d || isExcludedDomain(d)) continue;
            // Derive clean brand name from domain if title looks like a listicle
            const baseLabel = d.split(".")[0];
            const cleanName =
              baseLabel.charAt(0).toUpperCase() + baseLabel.slice(1);
            upsertCandidate(
              {
                name: cleanName,
                domain: d,
                reason: src.title ? `Surfaced in live market search: ${src.title.slice(0, 110)}` : `Direct ${niche} competitor`,
              },
              "tavily"
            );
          }
        }
      } catch (err: any) {
        console.warn("[/api/discover] Tavily fallback failed:", err?.message || err);
      }
    }

    // 3. Score, compare against target profile, and return the top 5 best-matched competitors
    const ranked = Array.from(candidatesMap.values())
      .map((c) => ({
        ...c,
        relevanceScore: scoreCandidate(c, businessName, nicheKeywords, scale, location),
      }))
      .filter((c) => c.relevanceScore >= 25)
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .slice(0, 5)
      .map(({ sources, ...rest }) => ({
        ...rest,
        matchSource: Array.from(sources).join("+"),
      }));

    if (ranked.length === 0) {
      return NextResponse.json({ source: "none", competitors: [] });
    }

    const overallSource = ranked.some((r) => r.matchSource.includes("gemini"))
      ? ranked.some((r) => r.matchSource.includes("tavily"))
        ? "gemini+tavily"
        : "gemini"
      : "tavily";

    return NextResponse.json({
      source: overallSource,
      competitors: ranked,
    });
  } catch (error: any) {
    console.error("[/api/discover] Unexpected error:", error?.message || error);
    return NextResponse.json({ source: "none", competitors: [] });
  }
}
