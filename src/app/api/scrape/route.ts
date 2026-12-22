import { NextRequest, NextResponse } from "next/server";
import ContextDev from "context.dev";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rateLimit";
import { searchWeb } from "@/lib/tavilySearch";
import { z } from "zod";

const ScrapeSchema = z.object({
  domain: z.string().min(1).max(250),
});

function normalizeBaseUrl(raw: string): { baseUrl: string; hostname: string } {
  const trimmed = raw.trim().replace(/\/+$/, "");
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProtocol);
    return {
      baseUrl: `${parsed.protocol}//${parsed.host}`,
      hostname: parsed.hostname.replace(/^www\./i, "").toLowerCase(),
    };
  } catch {
    const clean = trimmed.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    return {
      baseUrl: `https://${clean}`,
      hostname: clean.replace(/^www\./i, "").toLowerCase(),
    };
  }
}

function htmlToCleanText(html: string): string {
  return html
    .replace(/<script[^>]*>[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[^>]*>[\s\S]*?<\/style>/gi, " ")
    .replace(/<noscript[^>]*>[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<svg[^>]*>[\s\S]*?<\/svg>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<\/(p|div|li|h[1-6]|tr|section|article|header|footer)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim()
    .slice(0, 7000);
}

async function fetchPageWithContextDev(
  url: string,
  client: any,
  apiKey: string
): Promise<string> {
  // Tier 1: Context.dev SDK (6s ceiling)
  if (client) {
    try {
      const sdkPromise = (async () => {
        if (typeof client.web?.webScrapeMd === "function") {
          const response = await client.web.webScrapeMd({ url });
          return response.markdown || response.content || "";
        }
        if (typeof client.scrape === "function") {
          const response = await client.scrape({ url });
          return response.markdown || response.text || "";
        }
        return "";
      })();

      const timeoutPromise = new Promise<string>((_, reject) =>
        setTimeout(() => reject(new Error("ContextDev SDK timed out")), 6000)
      );

      const content = await Promise.race([sdkPromise, timeoutPromise]);
      if (content && content.trim().length > 80) return content.trim();
    } catch (sdkErr) {
      console.warn(`[SCRAPE] Context.dev SDK failed for ${url}:`, (sdkErr as Error)?.message || sdkErr);
    }
  }

  // Tier 2: Context.dev REST API (6s ceiling)
  try {
    const apiRes = await fetch("https://api.context.dev/v1/scrape", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
        "x-api-key": apiKey,
      },
      body: JSON.stringify({ url }),
      signal: AbortSignal.timeout(6000),
    });

    if (apiRes.ok) {
      const apiData = await apiRes.json();
      const content = apiData.markdown || apiData.text || apiData.content || "";
      if (typeof content === "string" && content.trim().length > 80) {
        return content.trim();
      }
    }
  } catch (restErr) {
    console.warn(`[SCRAPE] Context.dev REST failed for ${url}:`, (restErr as Error)?.message || restErr);
  }

  return "";
}

async function fetchPageDirectly(url: string): Promise<string> {
  try {
    const response = await fetch(url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(5500),
    });
    if (!response.ok) return "";
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("text/html") && !contentType.includes("text/plain")) return "";
    const html = await response.text();
    const cleaned = htmlToCleanText(html);
    return cleaned.length > 80 ? cleaned : "";
  } catch {
    return "";
  }
}

async function fallbackTavilyExtract(
  hostname: string,
  urls: string[]
): Promise<Array<{ url: string; content: string }>> {
  const tavilyKey = process.env.TAVILY_API_KEY?.trim();
  if (!tavilyKey || tavilyKey.includes("your_tavily_api_key")) {
    return [];
  }

  const results: Array<{ url: string; content: string }> = [];

  // Tier 4a: Tavily Extract API for exact target URLs
  try {
    const extractRes = await fetch("https://api.tavily.com/extract", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        api_key: tavilyKey,
        urls: urls.slice(0, 4),
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (extractRes.ok) {
      const data = await extractRes.json();
      const rows = Array.isArray(data?.results) ? data.results : [];
      for (const row of rows) {
        const rawContent = typeof row?.raw_content === "string" ? row.raw_content.trim() : "";
        if (rawContent.length > 80 && row?.url) {
          results.push({ url: row.url, content: rawContent.slice(0, 7000) });
        }
      }
    }
  } catch (err) {
    console.warn("[SCRAPE] Tavily Extract fallback failed:", (err as Error)?.message || err);
  }

  if (results.length > 0) return results;

  // Tier 4b: Tavily Search fallback targeting the exact domain (homepage, pricing, features)
  try {
    const searchRes = await searchWeb(
      `site:${hostname} pricing OR plans OR features OR about`
    );
    if (searchRes?.sources?.length) {
      const formatted = searchRes.text?.trim() || "";
      if (formatted.length > 80) {
        results.push({
          url: searchRes.sources[0]?.uri || `https://${hostname}`,
          content: formatted.slice(0, 7000),
        });
      }
    }
  } catch (err) {
    console.warn("[SCRAPE] Tavily Search fallback failed:", (err as Error)?.message || err);
  }

  return results;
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
    const limit = await checkRateLimit(`scrape:${identifier}`, 60, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Rate limit exceeded. Please wait a moment before scraping again." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ScrapeSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Domain is required and must be valid", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { domain } = parsed.data;
    const { baseUrl, hostname } = normalizeBaseUrl(domain);
    const pagesToScrape = [
      baseUrl,
      `${baseUrl}/pricing`,
      `${baseUrl}/features`,
      `${baseUrl}/about`,
      `${baseUrl}/plans`,
    ];

    const apiKey = process.env.CONTEXT_DEV_API_KEY || process.env.CONTEXT_API_KEY;
    const useContextDev = !!apiKey && !apiKey.includes("your_context_api_key_here");

    let client: any = null;
    if (useContextDev) {
      try {
        client = new ContextDev({ apiKey });
      } catch (err) {
        console.warn("[SCRAPE] Failed to initialize ContextDev SDK, using fallback waterfall:", err);
      }
    }

    const usedMethods = new Set<string>();
    const sourceUrls: string[] = [];
    const sections: string[] = [];

    // Scrape core pages in parallel for fast multi-user throughput
    const primaryPages = pagesToScrape.slice(0, 3); // home, /pricing, /features
    const secondaryPages = pagesToScrape.slice(3); // /about, /plans

    const scrapeOne = async (url: string) => {
      if (useContextDev && apiKey) {
        const ctxContent = await fetchPageWithContextDev(url, client, apiKey);
        if (ctxContent) {
          return { url, content: ctxContent, method: "context.dev" };
        }
      }
      const directContent = await fetchPageDirectly(url);
      if (directContent) {
        return { url, content: directContent, method: "direct-html" };
      }
      return null;
    };

    const primaryResults = await Promise.allSettled(primaryPages.map(scrapeOne));
    for (const r of primaryResults) {
      if (r.status === "fulfilled" && r.value) {
        usedMethods.add(r.value.method);
        sourceUrls.push(r.value.url);
        sections.push(`\n\n--- PAGE: ${r.value.url} (via ${r.value.method}) ---\n${r.value.content}`);
      }
    }

    // Check secondary pages only if we still have thin data or missing pricing
    const currentLen = sections.join("").length;
    if (currentLen < 1200 || !sourceUrls.some((u) => u.includes("/pricing"))) {
      const secondaryResults = await Promise.allSettled(secondaryPages.map(scrapeOne));
      for (const r of secondaryResults) {
        if (r.status === "fulfilled" && r.value) {
          usedMethods.add(r.value.method);
          sourceUrls.push(r.value.url);
          sections.push(`\n\n--- PAGE: ${r.value.url} (via ${r.value.method}) ---\n${r.value.content}`);
        }
      }
    }

    // Automatic Tier 4 fallback: Tavily Extract / Search if Context.dev + direct fetch returned empty/thin
    if (sections.join("").trim().length < 250) {
      console.warn(`[SCRAPE] Context.dev + direct fetch returned thin data for ${hostname}; triggering Tavily fallback.`);
      const tavilyResults = await fallbackTavilyExtract(hostname, pagesToScrape);
      for (const item of tavilyResults) {
        usedMethods.add("tavily-fallback");
        if (!sourceUrls.includes(item.url)) sourceUrls.push(item.url);
        sections.push(`\n\n--- PAGE: ${item.url} (via tavily-fallback) ---\n${item.content}`);
      }
    }

    const combinedText = sections.join("");
    const extractionMethod =
      usedMethods.size === 0
        ? "none"
        : usedMethods.size === 1
        ? Array.from(usedMethods)[0]
        : "mixed";

    console.log(
      `[SCRAPE PIPELINE] Domain: ${hostname} | Method: ${extractionMethod} | Sources: ${sourceUrls.length} | Length: ${combinedText.length} chars`
    );

    return NextResponse.json({
      domain,
      scrapedContent: combinedText,
      sourceUrls,
      extractionMethod,
      unreachable: combinedText.trim().length === 0,
    });
  } catch (error: any) {
    console.error("Error in /api/scrape:", error);
    return NextResponse.json({ error: "Failed to scrape target domain" }, { status: 500 });
  }
}
