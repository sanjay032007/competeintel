import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { resolveAuthorizedWorkspaceKey } from "@/lib/hindsight/client";
import { listWorkspaceMemories, type ExplorerMemoryKind } from "@/lib/hindsight/explorer";

export async function GET(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const limitCheck = await checkRateLimit(`hindsight-memories:${ip}`, 30, 60 * 1000);
    if (!limitCheck.success) {
      return NextResponse.json(
        { error: "Too many requests. Please slow down." },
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
        { error: "Unauthorized. Please sign in to access Memory Explorer." },
        { status: 401 }
      );
    }

    const searchParams = req.nextUrl.searchParams;
    const requestedWorkspace = searchParams.get("workspaceKey");
    if (!requestedWorkspace || !requestedWorkspace.trim()) {
      return NextResponse.json(
        { error: "workspaceKey query parameter is required." },
        { status: 400 }
      );
    }

    const resolvedWorkspace = await resolveAuthorizedWorkspaceKey({
      userId: user.id,
      appMetadata: user.app_metadata,
      requestedWorkspaceKey: requestedWorkspace,
      supabase,
    });

    if (!resolvedWorkspace) {
      return NextResponse.json(
        { error: "Forbidden. You are not authorized for this workspace." },
        { status: 403 }
      );
    }

    const rawType = searchParams.get("type") || "all";
    const type: "all" | ExplorerMemoryKind =
      rawType === "observation" || rawType === "change" || rawType === "feedback"
        ? rawType
        : "all";

    const competitor = searchParams.get("competitor") || undefined;
    const dateFrom = searchParams.get("dateFrom") || undefined;
    const dateTo = searchParams.get("dateTo") || undefined;
    const limit = Number(searchParams.get("limit") || "12");
    const offset = Number(searchParams.get("offset") || "0");
    const includeInsights = searchParams.get("insights") === "1";

    const result = await listWorkspaceMemories({
      userId: user.id,
      workspaceKey: resolvedWorkspace,
      competitor,
      type,
      dateFrom,
      dateTo,
      limit: Number.isFinite(limit) ? limit : 12,
      offset: Number.isFinite(offset) ? offset : 0,
      includeInsights,
    });

    return NextResponse.json({
      workspaceKey: resolvedWorkspace,
      available: result.available,
      items: result.items,
      total: result.total,
      limit: result.limit,
      offset: result.offset,
      hasMore: result.hasMore,
      competitors: result.competitors,
      ...(result.insights ? { insights: result.insights } : {}),
    });
  } catch (err) {
    console.error("Error in GET /api/hindsight/memories:", err);
    return NextResponse.json(
      { error: "Failed to load workspace memories." },
      { status: 500 }
    );
  }
}
