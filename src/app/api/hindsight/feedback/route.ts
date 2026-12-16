import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { resolveAuthorizedWorkspaceKey } from "@/lib/hindsight/client";
import { retainAdvisorFeedback } from "@/lib/hindsight/feedback";
import { z } from "zod";

const FeedbackSchema = z.object({
  workspaceKey: z.string().min(1).max(250),
  targetBusinessName: z.string().max(250).optional(),
  recommendationId: z.string().min(1).max(160),
  rating: z.enum(["helpful", "not_helpful"]),
  explanation: z.string().max(1000).optional(),
  recommendationExcerpt: z.string().max(600).optional(),
  question: z.string().max(400).optional(),
  competitorName: z.string().max(200).optional(),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limitCheck = await checkRateLimit(`hindsight-feedback:${ip}`, 20, 60 * 1000);
    if (!limitCheck.success) {
      return NextResponse.json(
        { error: "Too many feedback requests. Please slow down." },
        { status: 429 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Unauthorized. Please sign in to submit feedback." },
        { status: 401 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = FeedbackSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid feedback payload", details: parsed.error.format() },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const resolvedWorkspace = await resolveAuthorizedWorkspaceKey({
      userId: user.id,
      appMetadata: user.app_metadata,
      requestedWorkspaceKey: data.workspaceKey || data.targetBusinessName,
      supabase,
    });

    if (!resolvedWorkspace) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorized for this workspace." },
        { status: 403 }
      );
    }

    const result = await retainAdvisorFeedback({
      userId: user.id,
      workspaceKey: resolvedWorkspace,
      recommendationId: data.recommendationId,
      rating: data.rating,
      explanation: data.explanation,
      recommendationExcerpt: data.recommendationExcerpt,
      question: data.question,
      competitorName: data.competitorName,
    });

    return NextResponse.json({
      ok: true,
      retained: result.retained,
      skippedDuplicate: Boolean(result.skippedDuplicate),
      reason: result.reason,
      ...(result.documentId ? { documentId: result.documentId } : {}),
    });
  } catch (err) {
    console.error("Error in POST /api/hindsight/feedback:", err);
    return NextResponse.json(
      { error: "Failed to save feedback." },
      { status: 500 }
    );
  }
}
