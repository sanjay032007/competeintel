import { NextRequest, NextResponse } from "next/server";
import { GoogleGenAI, Type } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { checkGuestAuditGate } from "@/lib/guestAudit";
import { z } from "zod";

const ClassifySchema = z.object({
  businessName: z.string().max(200).optional().default(""),
  website: z.string().max(250).optional().default(""),
  description: z.string().max(3000).optional().default(""),
  location: z.string().max(200).optional().default(""),
}).refine(data => data.businessName || data.website || data.description, {
  message: "At least one of businessName, website, or description is required",
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 20 per minute per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`classify:${ip}`, 20, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many classification requests. Please wait a moment." },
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
    const parsed = ClassifySchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid classification parameters", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { businessName, website, description, location } = parsed.data;

    const hasApiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";
    if (!hasApiKey) {
      // Sandbox fallback mode
      const isLocal = !!location || !website;
      return NextResponse.json({
        niche: description || (businessName ? `${businessName} Services` : "General Business Services"),
        scale: isLocal ? "local" : "startup"
      });
    }

    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const prompt = `
    Analyze the following business profile and classify its specific niche/segment and its operational scale.

    Business Name: ${businessName || "Not provided"}
    Website: ${website || "Not provided"}
    Description: ${description || "Not provided"}
    Location/Service Area: ${location || "Not explicitly provided"}

    Based on the information above:
    1. Determine the highly specific niche/segment (e.g., "AI ambient clinical scribe", or "Local Dental Clinic").
    2. Determine the scale. Choose exactly one of the following: "local", "regional", "national", or "startup".
       - "local": Serves a single city, town, or neighborhood.
       - "regional": Serves a specific state, county, or multi-city area.
       - "national": Serves an entire country or has global reach.
       - "startup": A digital-first or SaaS company that operates with global/tech reach.

    Return the result strictly as a JSON object matching the requested schema.
    `;

    const response = await generateContentWithModelFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            niche: {
              type: Type.STRING,
              description: "The highly specific niche or segment of the business."
            },
            scale: {
              type: Type.STRING,
              enum: ["local", "regional", "national", "startup"],
              description: "The operational scale of the business."
            }
          },
          required: ["niche", "scale"]
        }
      }
    });

    if (!response.text) {
      throw new Error("Empty response from Gemini");
    }

    const data = JSON.parse(response.text);

    return NextResponse.json(data);
  } catch (error: any) {
    console.error("Error in /api/classify:", error);
    return NextResponse.json({ error: "Failed to classify business segment" }, { status: 500 });
  }
}
