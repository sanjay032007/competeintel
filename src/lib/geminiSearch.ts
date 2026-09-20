import { GoogleGenAI } from "@google/genai";
import { generateContentWithModelFallback } from "@/lib/geminiFallback";

export async function getGroundedContext(query: string) {
  const hasApiKey = !!process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "your_gemini_api_key_here";
  if (!hasApiKey) {
    throw new Error("GEMINI_API_KEY is not configured properly");
  }

  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  
  const response = await generateContentWithModelFallback(ai, {
    contents: query,
    config: {
      tools: [{ googleSearch: {} }]
    }
  });

  if (!response || !response.text) {
    throw new Error("Empty response from Gemini search");
  }

  // Extract grounding metadata safely
  const groundingChunks = (response as any).candidates?.[0]?.groundingMetadata?.groundingChunks || [];
  
  const sources = groundingChunks
    .map((chunk: any) => chunk.web?.uri ? {
      title: chunk.web.title || "Source",
      uri: chunk.web.uri
    } : null)
    .filter(Boolean);

  // De-duplicate sources by URI
  const uniqueSources = Array.from(new Map(sources.map((s: any) => [s.uri, s])).values());

  return {
    text: response.text,
    sources: uniqueSources as { title: string; uri: string }[]
  };
}
