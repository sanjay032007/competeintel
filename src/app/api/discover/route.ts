import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { z } from "zod";

const DiscoverSchema = z.object({
  businessName: z.string().max(200).optional().default(""),
  niche: z.string().min(1).max(300),
  scale: z.string().min(1).max(100),
  location: z.string().max(300).optional().default(""),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 10 requests per minute per IP for discover)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`discover:${ip}`, 10, 60 * 1000);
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

    const { businessName, niche, scale, location } = parsed.data;

    const hasApiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";
    if (!hasApiKey) {
      return NextResponse.json({
        source: "none",
        competitors: []
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const isLocal = scale === "local" || scale === "regional";
    const geoContext = isLocal && location ? `in or near ${location}` : "globally";

    const prompt = `
    Find 3 to 5 real, active competitors for a business named "${businessName || 'the target business'}".
    
    CRITICAL MATCHING CRITERIA:
    1. NICHE: The competitors MUST exactly match the following niche: "${niche}". Do not return broad category competitors.
    2. SCALE: The competitors MUST operate at a "${scale}" scale. Do not compare a local business to a massive national enterprise, and do not compare an enterprise SaaS to a local mom-and-pop shop.
    3. GEOGRAPHY: The competitors MUST be located ${geoContext}. If the scale is local/regional, they must serve the same geographic area.

    For each competitor, provide:
    - name: The company's name.
    - domain: Their primary website domain (e.g., example.com).
    - reason: A short 1-sentence reason why they match this specific niche and scale.
    - address: If scale is local/regional, provide their street address or city/state. If national/startup, leave empty or provide their headquarters city.
    - lat: Approximate latitude (number).
    - lng: Approximate longitude (number).

    Return the result strictly as a valid JSON object matching this structure. Wrap the JSON in a markdown code block (i.e. starting with \`\`\`json and ending with \`\`\`):
    {
      "competitors": [
        {
          "name": "string",
          "domain": "string",
          "reason": "string",
          "address": "string",
          "lat": number,
          "lng": number
        }
      ]
    }

    CRITICAL: Wrap the JSON code block correctly. Do not output any other explanatory text.
    `;

    const response = await generateContentWithModelFallback(
      ai,
      {
        contents: prompt,
        config: {
          tools: [{ googleSearch: {} }]
        }
      },
      // Strict ceiling for /api/discover: 7s per attempt so if googleSearch hangs,
      // the chain quickly falls back to Gemini direct generation or Groq LLM within 22s.
      { attemptTimeoutMs: 7000, totalTimeoutMs: 22000 }
    );

    let text = response.text ? response.text.trim() : "";
    let cleanJson = text;

    // Robustly extract JSON object from markdown code blocks or surrounding text
    const markdownMatch = text.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (markdownMatch) {
      cleanJson = markdownMatch[1];
    } else {
      const firstOpen = text.indexOf('{');
      const lastClose = text.lastIndexOf('}');
      if (firstOpen !== -1 && lastClose !== -1 && lastClose > firstOpen) {
        cleanJson = text.substring(firstOpen, lastClose + 1);
      }
    }

    try {
      const data = JSON.parse(cleanJson.trim());
      if (data && Array.isArray(data.competitors) && data.competitors.length > 0) {
        return NextResponse.json(data);
      }
    } catch (parseErr: any) {
      console.warn("Failed to parse Gemini JSON output, generating fallback competitors:", parseErr?.message || parseErr);
    }

    console.warn("[/api/discover] Gemini output unusable — returning empty competitor set for manual user input.");
    return NextResponse.json({
      source: "none",
      competitors: []
    });

  } catch (error: any) {
    const status = error?.status ?? error?.code ?? error?.statusCode ?? "unknown";
    console.error(
      `[/api/discover] Gemini grounding failed: name=${error?.name || "unknown"} status=${status} message=${error?.message || error}`
    );
    if (error?.name === "AbortError" || /abort/i.test(String(error?.message || ""))) {
      console.error("[/api/discover] Cause: request timed out and was aborted.");
    } else if (status === 429 || /resource_exhausted|quota/i.test(String(error?.message || ""))) {
      console.error("[/api/discover] Cause: Gemini quota exhausted (429 RESOURCE_EXHAUSTED).");
    }
    return NextResponse.json({
      source: "none",
      competitors: []
    });
  }
}
