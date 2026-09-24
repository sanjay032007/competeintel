import { NextRequest, NextResponse } from "next/server";
import { checkGuestAuditGate, GUEST_AUDIT_COOKIE_NAME, verifyGuestAuditCookie, isGuestAuditUsedByIp } from "@/lib/guestAudit";
import { getClientIp } from "@/lib/rateLimit";
import { createClient } from "@/lib/supabase/server";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      return NextResponse.json({
        isAuthenticated: true,
        hasUsedFreeAudit: false,
      });
    }

    const cookieVal = req.cookies.get(GUEST_AUDIT_COOKIE_NAME)?.value;
    const hasUsedCookie = verifyGuestAuditCookie(cookieVal);
    const ip = getClientIp(req);
    const hasUsedIp = await isGuestAuditUsedByIp(ip);

    return NextResponse.json({
      isAuthenticated: false,
      hasUsedFreeAudit: hasUsedCookie || hasUsedIp,
    });
  } catch (error: any) {
    console.error("Error in /api/guest-audit/status:", error);
    return NextResponse.json({
      isAuthenticated: false,
      hasUsedFreeAudit: false,
    });
  }
}
