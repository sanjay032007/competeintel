import { NextRequest, NextResponse } from "next/server";
import {
  GUEST_AUDIT_COOKIE_NAME,
  createGuestAuditCookieToken,
  recordGuestAuditIp,
} from "@/lib/guestAudit";
import { getClientIp } from "@/lib/rateLimit";
import { createClient } from "@/lib/supabase/server";

export async function POST(req: NextRequest) {
  try {
    // If user is already authenticated, don't flag them as exhausted guest
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      return NextResponse.json({ success: true, isGuest: false });
    }

    const ip = getClientIp(req);
    await recordGuestAuditIp(ip);

    const token = createGuestAuditCookieToken();
    const res = NextResponse.json({
      success: true,
      hasUsedFreeAudit: true,
      isGuest: true,
    });

    res.cookies.set(GUEST_AUDIT_COOKIE_NAME, token, {
      path: "/",
      maxAge: 365 * 24 * 60 * 60, // 1 year
      httpOnly: false, // Accessible to client scripts while cryptographically signed
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
    });

    return res;
  } catch (error: any) {
    console.error("Error in /api/guest-audit/complete:", error);
    return NextResponse.json(
      { error: "Failed to record guest audit completion" },
      { status: 500 }
    );
  }
}
