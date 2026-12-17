"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/authContext";
import Navbar from "@/components/navbar";
import { Button } from "@/components/ui/button";
import {
  Mail,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  CheckCircle2,
} from "lucide-react";
import { BrandLogo } from "@/components/brand-logo";

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="18" height="18">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.16 0 9.97 0 12s.45 3.84 1.25 5.42l4.03-3.15Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98Z"
      />
    </svg>
  );
}

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const redirectUrl = searchParams.get("redirect") || "/";

  const { login, signup, loginWithGoogle, user } = useAuth();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Check URL query parameters for OAuth error
  const errorParam = searchParams.get("error");
  useEffect(() => {
    if (errorParam) {
      setError(decodeURIComponent(errorParam));
    }
  }, [errorParam]);

  const handleGoogleLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    setIsGoogleLoading(true);

    try {
      const result = await loginWithGoogle(redirectUrl);
      if (!result.success) {
        setError(result.error || "Failed to initiate Google sign in.");
        setIsGoogleLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred connecting to Google.");
      setIsGoogleLoading(false);
    }
  };

  // If already logged in, show status
  if (user) {
    return (
      <div className="w-full max-w-md p-6 rounded-lg border border-border bg-card text-center space-y-4">
        <div className="mx-auto h-10 w-10 rounded-md border border-border bg-muted text-foreground flex items-center justify-center">
          <CheckCircle2 className="h-5 w-5" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-semibold text-foreground tracking-tight">
            Already signed in
          </h2>
          <p className="text-xs text-muted-foreground">
            Signed in as <b className="text-foreground">{user.email}</b> ({user.name}).
          </p>
        </div>
        <Link
          href={redirectUrl}
          className="inline-flex items-center justify-center w-full gap-2 rounded-md font-medium h-9 bg-primary text-primary-foreground text-xs hover:bg-primary/90 transition-colors"
        >
          <span>Continue to audits</span>
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMsg(null);

    if (!email.trim() || !password.trim()) {
      setError("Please fill in all required fields.");
      return;
    }

    if (mode === "signup" && !name.trim()) {
      setError("Please enter your name.");
      return;
    }

    if (password.length < 6) {
      setError("Password must be at least 6 characters long.");
      return;
    }

    setIsSubmitting(true);

    try {
      if (mode === "signup") {
        const result = await signup(name.trim(), email.trim(), password);
        if (!result.success) {
          setError(result.error || "Failed to create account.");
          return;
        }
        if (result.requiresConfirmation) {
          setSuccessMsg("Account created! Please check your email inbox to verify your account, then sign in.");
          setMode("login");
          return;
        }
        setSuccessMsg("Account created successfully! Redirecting...");
      } else {
        const result = await login(email.trim(), password);
        if (!result.success) {
          setError(result.error || "Invalid email or password.");
          return;
        }
        setSuccessMsg("Signed in successfully! Redirecting...");
      }

      setTimeout(() => {
        router.push(redirectUrl);
      }, 400);
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="w-full max-w-md p-1.5 rounded-3xl border border-border/80 bg-muted/20 shadow-lg">
      <div className="w-full rounded-[calc(1.5rem-3px)] border border-border/60 bg-card p-6 sm:p-8 space-y-5 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        {/* Header */}
        <div className="space-y-1.5 text-center">
          <div className="flex items-center justify-center gap-2 pb-1">
            <BrandLogo className="h-5 w-5 text-foreground" />
            <span className="font-serif-header font-semibold text-base text-foreground tracking-tight">
              CompeteIntel
            </span>
          </div>
          <h1 className="font-serif-header text-2xl font-semibold tracking-tight text-foreground">
            {mode === "login" ? "Welcome back" : "Create account"}
          </h1>
          <p className="text-xs text-muted-foreground">
            {mode === "login"
              ? "Sign in to access your competitive audits and workspace memory."
              : "Create an account to track competitors and run full audits."}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 p-1 rounded-full border border-border bg-muted/40 text-xs font-medium">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-1.5 rounded-full transition-all cursor-pointer ${
              mode === "login"
                ? "bg-[#D95D39] text-[#FAF6F0] shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Sign in
          </button>
          <button
            type="button"
            onClick={() => {
              setMode("signup");
              setError(null);
            }}
            className={`py-1.5 rounded-full transition-all cursor-pointer ${
              mode === "signup"
                ? "bg-[#D95D39] text-[#FAF6F0] shadow-xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Create account
          </button>
        </div>

      {/* Status Banners */}
      {error && (
        <div className="p-3 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-md bg-muted border border-border text-foreground text-xs flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Google OAuth Quick Action */}
      <Button
        type="button"
        variant="outline"
        disabled={isGoogleLoading || isSubmitting}
        onClick={handleGoogleLogin}
        className="w-full gap-2 rounded-md h-9 bg-background text-foreground border border-border hover:bg-muted cursor-pointer text-xs transition-colors flex items-center justify-center font-medium"
      >
        {isGoogleLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
            <span>Connecting to Google...</span>
          </>
        ) : (
          <>
            <GoogleIcon className="h-4 w-4 shrink-0" />
            <span>{mode === "login" ? "Sign in with Google" : "Sign up with Google"}</span>
          </>
        )}
      </Button>

      {/* Visual Divider */}
      <div className="flex items-center gap-3">
        <div className="border-t border-border flex-1" />
        <span className="text-xs text-muted-foreground shrink-0 font-mono">
          or
        </span>
        <div className="border-t border-border flex-1" />
      </div>

      {/* Auth Form */}
      <form onSubmit={handleSubmit} className="space-y-3.5">
        {mode === "signup" && (
          <div className="space-y-1">
            <label className="text-xs font-medium text-foreground">
              Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Jane Doe"
              className="w-full h-9 px-3 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground transition-colors"
            />
          </div>
        )}

        <div className="space-y-1">
          <label className="text-xs font-medium text-foreground">
            Email
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full h-9 px-3 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground transition-colors"
          />
        </div>

        <div className="space-y-1">
          <div className="flex justify-between items-center">
            <label className="text-xs font-medium text-foreground">
              Password
            </label>
            {mode === "signup" && (
              <span className="text-[11px] text-muted-foreground">Min. 6 characters</span>
            )}
          </div>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-9 px-3 pr-9 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-foreground transition-colors font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full gap-2 rounded-full h-10 bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] cursor-pointer text-xs font-medium transition-colors mt-2"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Authenticating...</span>
            </>
          ) : (
            <>
              <span>{mode === "login" ? "Sign in" : "Create account"}</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-svh flex flex-col bg-background text-foreground">
      <Navbar />
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 pt-16">
        <Suspense
          fallback={
            <div className="p-8 text-center text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              <span>Loading...</span>
            </div>
          }
        >
          <LoginFormContent />
        </Suspense>
      </div>
    </main>
  );
}
