import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { mapSupabaseUserToPublic } from "@/lib/auth";

export async function GET(_req: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user }, error } = await supabase.auth.getUser();

    if (error || !user) {
      return NextResponse.json({ user: null });
    }

    return NextResponse.json({ user: mapSupabaseUserToPublic(user) });
  } catch (error: any) {
    console.error("Error in /api/auth/me:", error);
    return NextResponse.json({ user: null });
  }
}
