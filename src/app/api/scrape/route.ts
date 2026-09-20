import { NextRequest, NextResponse } from "next/server";
import ContextDev from "context.dev";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { z } from "zod";

const ScrapeSchema = z.object({
  domain: z.string().min(1).max(250),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 30 scrapes per minute per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`scrape:${ip}`, 30, 60 * 1000);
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

    // Ensure domain has protocol
    const baseUrl = domain.startsWith("http") ? domain : `https://${domain}`;
    
    const pagesToScrape = [
      baseUrl,
      `${baseUrl}/about`,
      `${baseUrl}/pricing`
    ];

    let combinedText = "";

    const apiKey = process.env.CONTEXT_DEV_API_KEY || process.env.CONTEXT_API_KEY;
    const useRealAPI = !!apiKey && !apiKey.includes("your_context_api_key_here");
    
    let client: any = null;
    if (useRealAPI) {
      try {
        client = new ContextDev({ apiKey });
      } catch (err) {
        console.warn("Failed to initialize ContextDev SDK, falling back to REST fetch:", err);
      }
    }

    for (const url of pagesToScrape) {
      try {
        if (useRealAPI) {
          let scrapedPageContent = "";

          // Method 1: Try ContextDev official SDK with a strict 8-second ceiling
          if (client) {
            try {
              const sdkPromise = (async () => {
                if (typeof client.web?.webScrapeMd === "function") {
                  const response = await client.web.webScrapeMd({ url });
                  return response.markdown || response.content || "";
                } else if (typeof client.scrape === "function") {
                  const response = await client.scrape({ url });
                  return response.markdown || response.text || "";
                }
                return "";
              })();

              const timeoutPromise = new Promise<string>((_, reject) =>
                setTimeout(() => reject(new Error("ContextDev SDK timed out")), 8000)
              );

              scrapedPageContent = await Promise.race([sdkPromise, timeoutPromise]);
            } catch (sdkErr) {
              console.warn(`SDK call failed or timed out for ${url}, trying direct REST API:`, sdkErr);
            }
          }

          // Method 2: Direct Context.dev REST API fallback if SDK call returned empty
          if (!scrapedPageContent) {
            const apiRes = await fetch("https://api.context.dev/v1/scrape", {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                "Authorization": `Bearer ${apiKey}`,
                "x-api-key": apiKey
              },
              body: JSON.stringify({ url }),
              signal: AbortSignal.timeout(8000)
            });

            if (apiRes.ok) {
              const apiData = await apiRes.json();
              scrapedPageContent = apiData.markdown || apiData.text || apiData.content || JSON.stringify(apiData);
            }
          }

          if (scrapedPageContent) {
            combinedText += `\n\n--- PAGE: ${url} (via Context.dev API) ---\n${scrapedPageContent}`;
            continue;
          }
        }

        // Demo / Fallback mode when API key is not configured or fails
        const response = await fetch(url, { 
          headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) CompeteIntel-Scraper/1.0' },
          signal: AbortSignal.timeout(4000)
        });
        
        if (response.ok) {
          const html = await response.text();
          const strippedText = html
            .replace(/<script[^>]*>([\S\s]*?)<\/script>/gmi, '')
            .replace(/<style[^>]*>([\S\s]*?)<\/style>/gmi, '')
            .replace(/<[^>]+>/gmi, ' ')
            .replace(/\s+/g, ' ')
            .substring(0, 6000);
            
          combinedText += `\n\n--- PAGE: ${url} (Fallback Web Fetch) ---\n${strippedText}`;
        }
      } catch (err) {
        console.warn(`Failed to scrape ${url}:`, err);
      }
    }

    console.log(`[SCRAPE PIPELINE] Domain: ${domain} | Scraped raw text length: ${combinedText.length} chars`);

    return NextResponse.json({
      domain,
      scrapedContent: combinedText,
      unreachable: combinedText.trim().length === 0
    });
  } catch (error: any) {
    console.error("Error in /api/scrape:", error);
    return NextResponse.json({ error: "Failed to scrape target domain" }, { status: 500 });
  }
}
