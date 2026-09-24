import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { mapSupabaseUserToPublic, createSessionToken, SESSION_COOKIE_NAME } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { z } from "zod";

const LoginSchema = z.object({
  email: z.string().email().max(250),
  password: z.string().min(1).max(200),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 10 login attempts per 5 minutes per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`login:${ip}`, 10, 5 * 60 * 1000);
    const rateLimitHeaders = {
      "X-RateLimit-Limit": "10",
      "X-RateLimit-Remaining": String(limit.remaining),
      "X-RateLimit-Reset": String(limit.resetTime),
      "X-RateLimit-Store": limit.store,
    };

    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many login attempts. Please wait a few minutes before trying again." },
        {
          status: 429,
          headers: rateLimitHeaders,
        }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = LoginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Please enter a valid email and password." },
        { status: 400, headers: rateLimitHeaders }
      );
    }

    const { email, password } = parsed.data;

    const supabase = await createClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });

    if (error) {
      return NextResponse.json(
        { error: error.message || "Invalid email or password." },
        { status: 401, headers: rateLimitHeaders }
      );
    }

    const user = mapSupabaseUserToPublic(data.user);

    const res = NextResponse.json({ success: true, user }, { headers: rateLimitHeaders });

    if (data.user?.id) {
      const sessionToken = createSessionToken(data.user.id);
      const isProduction = process.env.NODE_ENV === "production";
      res.cookies.set(SESSION_COOKIE_NAME, sessionToken, {
        httpOnly: true,
        secure: isProduction,
        sameSite: "lax",
        path: "/",
        maxAge: 7 * 24 * 60 * 60,
      });
    }

    return res;
  } catch (error: any) {
    console.error("Error in /api/auth/login:", error);
    return NextResponse.json(
      { error: "Authentication failed. Please try again." },
      { status: 500 }
    );
  }
}
