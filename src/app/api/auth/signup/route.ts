import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { mapSupabaseUserToPublic } from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rateLimit";
import { z } from "zod";

const SignupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters long").max(100),
  email: z.string().trim().email("Please provide a valid email address").max(250),
  password: z.string().min(6, "Password must be at least 6 characters long").max(128),
});

export async function POST(req: NextRequest) {
  try {
    // Rate Limiting (max 5 signups per 10 minutes per IP)
    const ip = getClientIp(req);
    const limit = await checkRateLimit(`signup:${ip}`, 5, 10 * 60 * 1000);
    if (!limit.success) {
      return NextResponse.json(
        { error: "Too many accounts created from this network. Please wait a while before trying again." },
        { status: 429 }
      );
    }

    const body = await req.json().catch(() => null);
    const parsed = SignupSchema.safeParse(body);
    if (!parsed.success) {
      const firstIssue = parsed.error.issues[0]?.message || "Invalid registration details";
      return NextResponse.json(
        { error: firstIssue },
        { status: 400 }
      );
    }

    const { name, email, password } = parsed.data;

    const supabase = await createClient();

    const { data, error } = await supabase.auth.signUp({
      email: email.trim().toLowerCase(),
      password,
      options: {
        data: {
          name: name.trim(),
          full_name: name.trim(),
        },
      },
    });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: error.status || 400 });
    }

    const user = mapSupabaseUserToPublic(data.user);

    return NextResponse.json(
      {
        success: true,
        user,
        requiresConfirmation: !data.session,
      },
      { status: 201 }
    );
  } catch (error: any) {
    console.error("Error in /api/auth/signup:", error);
    return NextResponse.json(
      { error: error?.message || "Failed to create account." },
      { status: 500 }
    );
  }
}
