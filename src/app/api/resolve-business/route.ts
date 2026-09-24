import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { checkGuestAuditGate } from "@/lib/guestAudit";
import { z } from "zod";

const ResolveBusinessSchema = z.object({
  businessName: z.string().min(1).max(200),
  location: z.string().max(200).optional().default(""),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 20 per minute per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`resolve:${ip}`, 20, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many business resolution requests. Please wait a moment." },
        { status: 429 }
      );
    }

    // Guest Audit Gate: 1 free audit for unauthenticated guests, unlimited for authenticated users
    const guestGate = await checkGuestAuditGate(req);
    if (!guestGate.allowed) {
      return NextResponse.json(
        {
          error: "You've used your free audit. Sign up to run more.",
          code: "GUEST_AUDIT_EXHAUSTED",
        },
        { status: 403 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = ResolveBusinessSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Business name is required", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { businessName, location } = parsed.data;

    const hasApiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";
    
    if (!hasApiKey) {
      return NextResponse.json({ found: false, message: "API key not configured. Please enter business details manually." });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
    Use Google Search grounding to search for information about the following business online:

    Business Name: "${businessName}"
    Location/Area Hint: "${location || "Not specified"}"

    INSTRUCTIONS:
    1. Search for this business to determine if it exists and what public information is available.
    2. If you CANNOT find credible information about this business online, return JSON with "found": false.
    3. If you find the business, extract:
       - niche: The specific industry or service segment (e.g. "Specialty Coffee Roaster", "HVAC Contractor").
       - scale: Exactly one of ["local", "regional", "national", "startup"].
       - category: Broad business category.
       - whatTheyOffer: Array of 2-4 key services or products offered (only what is publicly found).
       - serviceArea: The geographic area or neighborhood served (or "not publicly listed").
       - contactInfo: Public address, phone, or contact details found (or "not publicly listed").
    
    CRITICAL: Do NOT invent details. Mark missing or unfound fields as "not publicly listed".

    Return the result strictly as a valid JSON object matching this structure. Wrap the JSON in a markdown code block (i.e. starting with \`\`\`json and ending with \`\`\`):
    {
      "found": boolean,
      "niche": "string",
      "scale": "local" | "regional" | "national" | "startup",
      "localData": {
        "category": "string",
        "whatTheyOffer": ["string"],
        "serviceArea": "string",
        "contactInfo": "string"
      }
    }

    CRITICAL: Wrap the JSON code block correctly. Do not output any other explanatory text.
    `;

    const response = await generateContentWithModelFallback(ai, {
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }]
      }
    });

    if (!response.text) {
      return NextResponse.json({ found: false });
    }

    let text = response.text.trim();
    
    // Parse markdown JSON code block
    const match = text.match(/```json\s*([\s\S]*?)\s*```/) || text.match(/```\s*([\s\S]*?)\s*```/);
    const jsonString = match ? match[1] : text;
    
    const data = JSON.parse(jsonString.trim());
    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Error in /api/resolve-business:", error);
    return NextResponse.json({ found: false, error: "Failed to resolve business details" }, { status: 500 });
  }
}
