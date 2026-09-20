import { NextRequest, NextResponse } from "next/server";
import {
  getAdvisorResponseLangChain,
  verifyResponseLangChain,
} from "@/lib/advisorModelLangChain";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { z } from "zod";

const AdvisorChatSchema = z.object({
  question: z.string().min(1).max(2000),
  competitorData: z.string().max(100000).optional(),
  auditedCompanies: z.array(z.string().max(200)).max(50).optional(),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 15 requests per minute per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`advisor-lc:${ip}`, 15, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down and try again shortly." },
        { status: 429 }
      );
    }

    // Server-Side Auth Verification
    const supabase = await createClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser();
    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in to use the AI Advisor." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = AdvisorChatSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request payload", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const { question, competitorData, auditedCompanies } = parsed.data;

    // Step 1: Execute primary LangChain tool-calling React Agent
    const draft = await getAdvisorResponseLangChain(
      question,
      competitorData,
      auditedCompanies
    );

    // Step 2: Run Verifier Agent check on draft response
    const verification = await verifyResponseLangChain(
      draft.answer,
      competitorData,
      auditedCompanies
    );

    if (verification.passed) {
      console.log("[Verifier Agent (LangChain)] Original draft PASSED verification (0 issues found).");
      return NextResponse.json({
        answer: draft.answer,
        sources: draft.sources || [],
      });
    }

    // Draft failed verification -> trigger single revision retry
    console.warn(
      `[Verifier Agent (LangChain)] Original draft FAILED verification with ${verification.issues.length} issue(s):`,
      verification.issues
    );

    const retryInstruction = `Your previous draft stated unverified specifics as fact. Revise to clearly disclose which information is general research vs. verified audit data. Issues found: ${verification.issues.join(
      "; "
    )}`;
    console.log("[Verifier Agent (LangChain)] Triggering single revision retry with main advisor...");

    const revised = await getAdvisorResponseLangChain(
      question,
      competitorData,
      auditedCompanies,
      retryInstruction
    );

    // Step 3: Run verifier check on revised draft
    const retryVerification = await verifyResponseLangChain(
      revised.answer,
      competitorData,
      auditedCompanies
    );

    if (retryVerification.passed) {
      console.log(
        "[Verifier Agent (LangChain)] Revised draft successfully FIXED all issues and PASSED verification."
      );
    } else {
      console.warn(
        `[Verifier Agent (LangChain)] PERSISTENT ISSUE: Revised draft still had ${retryVerification.issues.length} issue(s) after retry:`,
        retryVerification.issues
      );
    }

    // Combine and deduplicate sources
    const combinedSources = Array.from(
      new Map(
        [...(draft.sources || []), ...(revised.sources || [])]
          .filter((s) => s.uri)
          .map((s) => [s.uri, s])
      ).values()
    );

    return NextResponse.json({
      answer: revised.answer,
      sources: combinedSources,
    });
  } catch (error: any) {
    console.error("Error in /api/advisor-chat-langchain:", error);
    return NextResponse.json(
      { error: "Failed to generate advisor response. Please try again." },
      { status: 500 }
    );
  }
}
