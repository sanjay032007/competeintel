import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getRateLimitIdentifier } from "@/lib/rateLimit";
import { retainCompetitorObservation, type ExtractedSchemaType } from "@/lib/hindsight/retain";
import { resolveAuthorizedWorkspaceKey } from "@/lib/hindsight/client";
import { z } from "zod";

const ExtractSchema = z.object({
  domain: z.string().max(250).optional(),
  businessName: z.string().max(250).optional(),
  workspaceKey: z.string().max(250).optional(),
  targetBusinessName: z.string().max(250).optional(),
  isSelf: z.boolean().optional(),
  sourceUrls: z.array(z.string().max(1000)).max(20).optional(),
  schemaType: z.enum(["scraped", "local"]).optional().default("scraped"),
  scrapedContent: z.string().max(200000).optional(),
});

async function tryRetainCompetitorMemory(params: {
  workspaceKey?: string;
  targetBusinessName?: string;
  competitorName: string;
  domain?: string;
  schemaType: ExtractedSchemaType;
  isSelf?: boolean;
  extracted: Record<string, any>;
  scrapedContent: string;
  sourceUrls?: string[];
}) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user?.id) {
      return; // Unauthenticated guest audits are not persisted to Hindsight
    }

    const resolvedWorkspace = await resolveAuthorizedWorkspaceKey({
      userId: user.id,
      appMetadata: user.app_metadata,
      requestedWorkspaceKey: params.workspaceKey || params.targetBusinessName,
      fallbackName: params.domain || params.competitorName,
      supabase,
    });

    if (!resolvedWorkspace) {
      return;
    }

    await retainCompetitorObservation({
      userId: user.id,
      workspaceKey: resolvedWorkspace,
      targetBusinessName: params.targetBusinessName || params.workspaceKey,
      competitorName: params.competitorName,
      domain: params.domain,
      schemaType: params.schemaType,
      isSelf: params.isSelf,
      extracted: params.extracted,
      scrapedContent: params.scrapedContent,
      sourceUrls: params.sourceUrls,
    });
  } catch (err) {
    console.warn("[EXTRACT PIPELINE] Hindsight retention skipped safely:", err);
  }
}

export async function POST(req: NextRequest) {
  try {
    // Per-user rate limit when signed in so concurrent users on the same Wi-Fi don't collide
    let userId: string | null = null;
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      userId = user?.id || null;
    } catch {}
    const identifier = getRateLimitIdentifier(req, userId);
    const limit = await checkRateLimit(`extract:${identifier}`, 60, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many extraction requests. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ExtractSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid payload parameters", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const {
      domain,
      scrapedContent,
      schemaType,
      businessName,
      workspaceKey,
      targetBusinessName,
      isSelf,
      sourceUrls,
    } = parsed.data;

    if (!scrapedContent || typeof scrapedContent !== "string") {
      return NextResponse.json({
        insufficientData: true,
        reason: "Website unreachable or returned no content",
        ...(schemaType === "local" ? {
          category: "Website unreachable",
          whatTheyOffer: [],
          serviceArea: "Not available (site unreachable)",
          contactInfo: "Not available (site unreachable)"
        } : {
          pricing: "Website unreachable or returned no content",
          keyFeatures: [],
          positioning: "Website unreachable or returned no content",
          teamSignal: "Website unreachable or returned no content",
          productSummary: "Website unreachable or returned no content"
        })
      });
    }

    // Check if scrapedContent is empty, a placeholder string, or too short to contain real content
    const trimmedScraped = scrapedContent.trim();
    const isPlaceholderOrEmpty = 
      trimmedScraped.length < 80 || 
      (trimmedScraped.startsWith("Extracted online profile summary for") && !trimmedScraped.includes("--- PAGE:"));

    if (isPlaceholderOrEmpty) {
      console.log(`[EXTRACT PIPELINE] Domain: ${domain || businessName} | Insufficient scrape data (${trimmedScraped.length} chars). Skipping extraction.`);
      
      if (schemaType === "local") {
        return NextResponse.json({
          insufficientData: true,
          reason: "Website unreachable or returned no content",
          category: "Website unreachable or returned no content",
          whatTheyOffer: [],
          serviceArea: "Not available (site unreachable)",
          contactInfo: "Not available (site unreachable)"
        });
      }

      return NextResponse.json({
        insufficientData: true,
        reason: "Website unreachable or returned no content",
        pricing: "Website unreachable or returned no content",
        keyFeatures: [],
        positioning: "Website unreachable or returned no content",
        teamSignal: "Website unreachable or returned no content",
        productSummary: "Website unreachable or returned no content"
      });
    }

    const hasApiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";
    if (!hasApiKey) {
      return NextResponse.json({
        insufficientData: true,
        reason: "API key not configured",
        pricing: "Not available",
        keyFeatures: [],
        positioning: "Not available",
        teamSignal: "Not available",
        productSummary: "Not available"
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    if (schemaType === "local") {
      const prompt = `
      Extract structured local business information strictly from the following scraped website text.
      Target Business: ${domain || businessName}

      Extract the following fields based ONLY on what is explicitly present in the text:
      1. category: Broad category of the business (e.g. "Dental Clinic", "Italian Restaurant", "HVAC Contractor").
      2. whatTheyOffer: Array of up to 4 core services or products explicitly mentioned in the text.
      3. serviceArea: Service region, neighborhood, or city served (or "Not specified on page").
      4. contactInfo: Contact details, phone, address, or listing info found (or "Not specified on page").

      CRITICAL: Do NOT invent or assume any details. Only extract facts directly supported by the scraped text.

      Scraped Text:
      ${scrapedContent.substring(0, 30000)}
      `;

      const response = await generateContentWithModelFallback(ai, {
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              whatTheyOffer: { 
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              serviceArea: { type: Type.STRING },
              contactInfo: { type: Type.STRING }
            },
            required: ["category", "whatTheyOffer", "serviceArea", "contactInfo"]
          }
        }
      });

      if (!response.text) throw new Error("Empty response from Gemini");
      const extractedLocal = JSON.parse(response.text);
      await tryRetainCompetitorMemory({
        workspaceKey,
        targetBusinessName,
        competitorName: businessName || domain || "Unknown Business",
        domain,
        schemaType: "local",
        isSelf,
        extracted: extractedLocal,
        scrapedContent,
        sourceUrls,
      });
      return NextResponse.json(extractedLocal);
    }

    // Default: Scraped schema
    const prompt = `
    Extract structured competitive information about the company strictly from the following scraped website text.
    Expected Company / Brand: ${businessName || domain}
    Scraped Domain: ${domain || "unknown"}
    ${targetBusinessName ? `Benchmark Target Industry Context (user's brand): ${targetBusinessName}` : ""}

    FIRST — IDENTITY VERIFICATION:
    Check whether the scraped website text genuinely belongs to "${businessName || domain}" and matches its expected business/product category.
    For example, if the expected brand is a dairy/food company but the scraped text sells toilet cleaners, floor gel, or unrelated industrial supplies, set identityMatch=false and explain why in identityMismatchReason.

    Extract the following fields based ONLY on what is explicitly found on the page:
    1. pricing: Strictly product prices, subscription plan names, and billing amounts WITH currency, unit/pack size, and billing cycle (e.g., "$9/mo billed yearly", "₹30 per 500ml pack"). Do NOT put shipping policies (e.g., "Free shipping over $75") or promotional banners in pricing. If no product/subscription pricing was captured from the page, return "Pricing not captured". DO NOT invent fake prices.
    2. keyFeatures: An array of up to 4 core product features or offerings explicitly mentioned (avoid generic slogans like "100% Satisfaction Guarantee").
    3. positioning: The market positioning or value proposition (1-2 sentences) derived strictly from their page messaging.
    4. teamSignal: Strictly team size, employee count, leadership, or company scale facts explicitly mentioned (NOT locations or marketing copy). If absent, return "Not publicly listed".
    5. shippingPolicy: Optional shipping threshold or delivery fee policy if explicitly mentioned (otherwise empty string "").

    CRITICAL: Do NOT invent fake numbers, fake currencies, or assumptions. All information must be grounded in the provided page text.

    Scraped Text to Analyze:
    ${scrapedContent.substring(0, 30000)}
    `;

    console.log(`[EXTRACT PIPELINE] Domain: ${domain || businessName} | Input Scraped Content Length: ${scrapedContent.length} chars`);

    const response = await generateContentWithModelFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            identityMatch: { type: Type.BOOLEAN },
            identityMismatchReason: { type: Type.STRING },
            pricing: { type: Type.STRING },
            shippingPolicy: { type: Type.STRING },
            keyFeatures: { 
              type: Type.ARRAY,
              items: { type: Type.STRING }
            },
            positioning: { type: Type.STRING },
            teamSignal: { type: Type.STRING },
            productSummary: { type: Type.STRING }
          },
          required: ["identityMatch", "pricing", "keyFeatures", "positioning", "teamSignal"]
        }
      }
    });

    if (!response.text) throw new Error("Empty response from Gemini");
    const extractedData = JSON.parse(response.text);
    console.log(`[EXTRACT PIPELINE RESULT] Domain: ${domain || businessName} | Result:`, JSON.stringify(extractedData));

    // Reject mismatched domain/company data so wrong-industry observations never poison reports or memory
    if (extractedData.identityMatch === false) {
      const reason =
        extractedData.identityMismatchReason ||
        `Scraped domain (${domain || "unknown"}) does not match ${businessName || "the expected company"}.`;
      console.warn(`[EXTRACT PIPELINE] Identity mismatch rejected for ${businessName || domain}: ${reason}`);
      return NextResponse.json({
        insufficientData: true,
        identityMismatch: true,
        reason,
        pricing: "Pricing not captured (domain mismatch)",
        keyFeatures: [],
        positioning: "Verify the official company website before re-running this audit.",
        teamSignal: "Not publicly listed",
        productSummary: `Website mismatch detected: ${reason}`,
      });
    }

    // Never leak shipping thresholds into pricing field
    if (
      typeof extractedData.pricing === "string" &&
      /free\s+shipping/i.test(extractedData.pricing) &&
      !/\/mo|\/yr|per\s+month|per\s+year|mrp|pack|\$\d+\s*(?:starter|pro|plus|business|plan)/i.test(extractedData.pricing)
    ) {
      extractedData.shippingPolicy = extractedData.shippingPolicy || extractedData.pricing;
      extractedData.pricing = "Pricing not captured";
    }

    await tryRetainCompetitorMemory({
      workspaceKey,
      targetBusinessName,
      competitorName: businessName || domain || "Unknown Business",
      domain,
      schemaType: "scraped",
      isSelf,
      extracted: extractedData,
      scrapedContent,
      sourceUrls,
    });

    return NextResponse.json(extractedData);
  } catch (error: any) {
    console.error("Error in /api/extract:", error);
    return NextResponse.json({ error: "Failed to extract features from business data" }, { status: 500 });
  }
}
