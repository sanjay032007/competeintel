import { NextRequest, NextResponse } from "next/server";
import { getAdvisorResponse, verifyResponse } from "@/lib/advisorModel";
import { filterCleanSources } from "@/lib/sourceUrls";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { resolveAuthorizedWorkspaceKey } from "@/lib/hindsight/client";
import { recallHistoricalContext, type HistoricalMemoryItem } from "@/lib/hindsight/recall";
import {
  detectCompetitorChanges,
  fetchHistoricalSnapshotsForWorkspace,
  formatDetectedChangesContext,
  parseCurrentAuditSnapshots,
  retainDetectedChanges,
  type DetectedCompetitorChange,
} from "@/lib/hindsight/changes";
import { recallFeedbackContext } from "@/lib/hindsight/feedback";
import { extractAuditProvenance } from "@/lib/hindsight/provenance";
import { z } from "zod";

const AdvisorChatSchema = z.object({
  question: z.string().min(1).max(2000),
  competitorData: z.string().max(100000).optional(),
  auditedCompanies: z.array(z.string().max(200)).max(50).optional(),
  workspaceKey: z.string().max(250).optional(),
  targetBusinessName: z.string().max(250).optional(),
  conversationHistory: z
    .array(
      z.object({
        role: z.enum(["user", "advisor"]),
        content: z.string().max(4000),
      })
    )
    .max(20)
    .optional(),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 15 requests per minute per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`advisor:${ip}`, 15, 60 * 1000);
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

    const {
      question,
      competitorData,
      auditedCompanies,
      workspaceKey,
      targetBusinessName,
      conversationHistory,
    } = parsed.data;

    const conversationHistoryContext =
      Array.isArray(conversationHistory) && conversationHistory.length > 0
        ? conversationHistory
            .slice(-12)
            .map(
              (turn) =>
                `${turn.role === "user" ? "User" : "Advisor"}: ${turn.content.trim().slice(0, 1200)}`
            )
            .join("\n\n")
        : "";

    // Step 0: Recall historical memories, user feedback & detect changes vs. current audit (graceful fallback on error/unconfigured)
    let historicalMemoryContext = "";
    let detectedChangesContext = "";
    let feedbackContext = "";
    let recalledMemories: HistoricalMemoryItem[] = [];
    let detectedChanges: DetectedCompetitorChange[] = [];
    const resolvedWorkspace = await resolveAuthorizedWorkspaceKey({
      userId: user.id,
      appMetadata: user.app_metadata,
      requestedWorkspaceKey: workspaceKey || targetBusinessName,
      fallbackName: auditedCompanies?.[0],
      supabase,
    });

    if (resolvedWorkspace) {
      const [historicalSnapshots, feedbackRes] = await Promise.all([
        fetchHistoricalSnapshotsForWorkspace({
          userId: user.id,
          workspaceKey: resolvedWorkspace,
        }),
        recallFeedbackContext({
          userId: user.id,
          workspaceKey: resolvedWorkspace,
          question,
          competitors: auditedCompanies,
        }),
      ]);

      const recalled = await recallHistoricalContext({
        userId: user.id,
        workspaceKey: resolvedWorkspace,
        question,
        auditedCompanies,
        knownSnapshots: historicalSnapshots,
      });

      historicalMemoryContext = recalled.formattedContext;
      recalledMemories = recalled.memories;
      feedbackContext = feedbackRes.formattedContext;

      if (competitorData && historicalSnapshots.length > 0) {
        const currentSnapshots = parseCurrentAuditSnapshots(competitorData);
        for (const curr of currentSnapshots) {
          detectedChanges.push(...detectCompetitorChanges(curr, historicalSnapshots));
        }
        if (detectedChanges.length > 0) {
          detectedChangesContext = formatDetectedChangesContext(detectedChanges);
          await retainDetectedChanges({
            userId: user.id,
            workspaceKey: resolvedWorkspace,
            changes: detectedChanges,
          });
        }
      }
    }

    const auditProvenance = extractAuditProvenance(competitorData);

    const combinedHistoricalContext = [historicalMemoryContext, detectedChangesContext, feedbackContext]
      .filter(Boolean)
      .join("\n\n");

    // Step 1: Generate initial draft response from main advisor agent
    const draft = await getAdvisorResponse(
      question,
      competitorData,
      auditedCompanies,
      undefined,
      undefined,
      historicalMemoryContext,
      detectedChangesContext,
      feedbackContext,
      conversationHistoryContext
    );

    // Step 2: Run Verifier Agent check on the draft response
    const verification = await verifyResponse(
      draft.answer,
      competitorData,
      auditedCompanies,
      combinedHistoricalContext
    );

    if (verification.passed) {
      console.log("[Verifier Agent] Original draft PASSED verification (0 issues found).");
      return NextResponse.json({
        answer: draft.answer,
        sources: filterCleanSources(draft.sources || [], 8),
        recalledMemoriesCount: recalledMemories.length,
        recalledMemories: recalledMemories.slice(0, 6),
        detectedChangesCount: detectedChanges.length,
        detectedChanges: detectedChanges.slice(0, 10),
        auditProvenance,
      });
    }

    // Draft failed verification -> log issues and execute ONE retry
    console.warn(
      `[Verifier Agent] Original draft FAILED verification with ${verification.issues.length} issue(s):`,
      verification.issues
    );

    const retryInstruction = `Your previous draft stated unverified specifics as fact. Revise to clearly disclose which information is general research vs. verified audit data. Issues found: ${verification.issues.join("; ")}`;
    console.log("[Verifier Agent] Triggering single revision retry with main advisor...");

    const revised = await getAdvisorResponse(
      question,
      competitorData,
      auditedCompanies,
      undefined,
      retryInstruction,
      historicalMemoryContext,
      detectedChangesContext,
      feedbackContext,
      conversationHistoryContext
    );

    // Step 3: Verify the revised response to check whether the retry resolved the issues
    const retryVerification = await verifyResponse(
      revised.answer,
      competitorData,
      auditedCompanies,
      combinedHistoricalContext
    );

    if (retryVerification.passed) {
      console.log("[Verifier Agent] Revised draft successfully FIXED all issues and PASSED verification.");
    } else {
      console.warn(
        `[Verifier Agent] PERSISTENT ISSUE: Revised draft still had ${retryVerification.issues.length} issue(s) after retry:`,
        retryVerification.issues
      );
    }

    // Combine, sanitize, and deduplicate sources
    const combinedSources = filterCleanSources(
      [...(draft.sources || []), ...(revised.sources || [])],
      8
    );

    return NextResponse.json({
      answer: revised.answer,
      sources: combinedSources,
      recalledMemoriesCount: recalledMemories.length,
      recalledMemories: recalledMemories.slice(0, 6),
      detectedChangesCount: detectedChanges.length,
      detectedChanges: detectedChanges.slice(0, 10),
      auditProvenance,
    });
  } catch (error: any) {
    console.error("Error in /api/advisor-chat:", error);
    return NextResponse.json({ error: "Failed to generate advisor response. Please try again." }, { status: 500 });
  }
}

