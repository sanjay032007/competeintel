import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { resolveAuthorizedWorkspaceKey } from "@/lib/hindsight/client";
import { retainCompetitorObservation } from "@/lib/hindsight/retain";

const CompetitorSyncSchema = z.object({
  name: z.string().min(1).max(250),
  domain: z.string().max(250).optional(),
  isSelf: z.boolean().optional(),
  insufficientData: z.boolean().optional(),
  reason: z.string().max(500).optional(),
  pricing: z.string().max(2000).optional(),
  keyFeatures: z.array(z.string().max(500)).max(30).optional(),
  positioning: z.string().max(2000).optional(),
  teamSignal: z.string().max(1000).optional(),
  productSummary: z.string().max(3000).optional(),
  category: z.string().max(500).optional(),
  whatTheyOffer: z.array(z.string().max(500)).max(30).optional(),
  serviceArea: z.string().max(500).optional(),
  contactInfo: z.string().max(1000).optional(),
});

const SyncRequestSchema = z.object({
  workspaceKey: z.string().min(1).max(250),
  schemaType: z.enum(["scraped", "local"]).optional().default("scraped"),
  createdAt: z.string().optional(),
  competitors: z.array(CompetitorSyncSchema).min(1).max(25),
});

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`hindsight-sync:${ip}`, 10, 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many sync requests. Please wait a moment." },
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
        { error: "Unauthorized. Please sign in to sync workspace memory." },
        { status: 401 }
      );
    }

    const body = await req.json();
    const parsed = SyncRequestSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid audit sync payload." },
        { status: 400 }
      );
    }

    const resolvedWorkspace = await resolveAuthorizedWorkspaceKey({
      userId: user.id,
      appMetadata: user.app_metadata,
      requestedWorkspaceKey: parsed.data.workspaceKey,
      supabase,
    });

    if (!resolvedWorkspace) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorized for this workspace." },
        { status: 403 }
      );
    }

    let retainedCount = 0;
    let skippedCount = 0;
    let unavailable = false;

    for (const comp of parsed.data.competitors) {
      const res = await retainCompetitorObservation({
        userId: user.id,
        workspaceKey: resolvedWorkspace,
        targetBusinessName: parsed.data.workspaceKey,
        competitorName: comp.name,
        domain: comp.domain,
        schemaType: parsed.data.schemaType,
        isSelf: comp.isSelf,
        extracted: {
          insufficientData: comp.insufficientData,
          reason: comp.reason,
          pricing: comp.pricing,
          keyFeatures: comp.keyFeatures,
          positioning: comp.positioning,
          teamSignal: comp.teamSignal,
          productSummary: comp.productSummary,
          category: comp.category,
          whatTheyOffer: comp.whatTheyOffer,
          serviceArea: comp.serviceArea,
          contactInfo: comp.contactInfo,
        },
        observedAt: parsed.data.createdAt,
      });

      if (!res.retained && /not configured|unavailable/i.test(res.reason || "")) {
        unavailable = true;
        break;
      }
      if (res.retained) {
        retainedCount += 1;
      } else {
        skippedCount += 1;
      }
    }

    return NextResponse.json({
      available: !unavailable,
      workspaceKey: resolvedWorkspace,
      retainedCount,
      skippedCount,
    });
  } catch (err) {
    console.error("Error in POST /api/hindsight/sync:", err);
    return NextResponse.json(
      { error: "Failed to sync audit observations." },
      { status: 500 }
    );
  }
}
