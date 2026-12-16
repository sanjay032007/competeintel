import { NextResponse } from "next/server";
import { testHindsightConnection } from "@/lib/hindsight/client";

export async function GET() {
  const result = await testHindsightConnection(8000);

  return NextResponse.json(
    {
      status: result.ok ? "ok" : result.configured ? "error" : "unconfigured",
      ok: result.ok,
      configured: result.configured,
      hasApiKey: result.hasApiKey,
      hasBaseUrl: result.hasBaseUrl,
      baseOrigin: result.baseOrigin,
      ...(result.version ? { version: result.version } : {}),
      ...(result.error ? { error: result.error } : {}),
    },
    { status: result.ok ? 200 : result.configured ? 503 : 200 }
  );
}
