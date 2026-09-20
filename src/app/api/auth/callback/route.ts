import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";

export async function GET(request: Request) {
  const requestUrl = new URL(request.url);
  const code = requestUrl.searchParams.get("code");
  const redirectParam = requestUrl.searchParams.get("redirect") || requestUrl.searchParams.get("next") || "/";
  const errorDescription =
    requestUrl.searchParams.get("error_description") ||
    requestUrl.searchParams.get("error");

  // Determine safe base origin for redirects
  const forwardedHost = request.headers.get("x-forwarded-host");
  const isLocalEnv = process.env.NODE_ENV === "development";
  const baseOrigin = isLocalEnv
    ? requestUrl.origin
    : forwardedHost
    ? `https://${forwardedHost}`
    : requestUrl.origin;

  // Sanitize redirect target to avoid open redirects
  const safeRedirect =
    redirectParam.startsWith("/") && !redirectParam.startsWith("//")
      ? redirectParam
      : "/";

  if (errorDescription) {
    return NextResponse.redirect(
      `${baseOrigin}/login?error=${encodeURIComponent(errorDescription)}`
    );
  }

  if (code) {
    try {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);

      if (error) {
        console.error("Error exchanging code for session:", error);
        return NextResponse.redirect(
          `${baseOrigin}/login?error=${encodeURIComponent(error.message || "Failed to exchange authorization code.")}`
        );
      }

      const response = NextResponse.redirect(`${baseOrigin}${safeRedirect}`);

      // Set HMAC session token if user is present
      if (data?.user?.id) {
        try {
          const sessionToken = createSessionToken(data.user.id);
          const isProduction = process.env.NODE_ENV === "production";
          response.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
            httpOnly: true,
            secure: isProduction,
            sameSite: "lax",
            path: "/",
            maxAge: 7 * 24 * 60 * 60,
          });
        } catch (cookieErr) {
          console.warn("Could not set HMAC session token:", cookieErr);
        }
      }

      return response;
    } catch (err: any) {
      console.error("Unexpected error in auth callback:", err);
      return NextResponse.redirect(
        `${baseOrigin}/login?error=${encodeURIComponent(err?.message || "Authentication failed.")}`
      );
    }
  }

  // If no code was provided
  return NextResponse.redirect(
    `${baseOrigin}/login?error=${encodeURIComponent("No authorization code provided.")}`
  );
}
