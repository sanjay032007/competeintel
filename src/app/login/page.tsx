"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useAuth } from "@/lib/authContext";
import Navbar from "@/components/navbar";
import { Button } from "@/components/ui/button";
import {
  Cpu,
  Mail,
  Lock,
  User,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  ShieldCheck,
  CheckCircle2,
  Compass
} from "lucide-react";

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
      <div className="w-full max-w-md p-8 rounded-2xl border border-border bg-card shadow-lg text-center space-y-5 paper-shadow folded-corner">
        <div className="mx-auto h-12 w-12 rounded-xl border border-primary/20 bg-primary/10 text-primary flex items-center justify-center">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-black font-serif-header text-foreground tracking-tight">
            Already Signed In
          </h2>
          <p className="text-xs text-muted-foreground">
            You are logged in as <b className="text-foreground">{user.email}</b> ({user.name}).
          </p>
        </div>
        <Link
          href={redirectUrl}
          className="inline-flex items-center justify-center w-full gap-2 rounded-lg font-black h-11 bg-primary text-primary-foreground border-2 border-primary/25 cursor-pointer text-xs uppercase tracking-wider hover:bg-primary/90 transition-colors"
        >
          <span>Continue to Dashboard</span>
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
    <div className="w-full max-w-md rounded-2xl border border-border bg-card shadow-lg p-6 sm:p-8 space-y-6 paper-shadow folded-corner relative overflow-hidden">
      <div className="absolute top-0 left-0 right-0 h-1 bg-primary" />

      {/* Header */}
      <div className="space-y-2 text-center">
        <div className="inline-flex p-2.5 rounded-xl border border-primary/20 bg-primary/10 text-primary mb-1">
          <Cpu className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-black tracking-tight text-foreground font-serif-header">
          {mode === "login" ? "Welcome Back" : "Create Account"}
        </h1>
        <p className="text-xs text-muted-foreground font-medium max-w-xs mx-auto">
          {mode === "login"
            ? "Sign in to access your competitor intelligence audits and strategy dossiers."
            : "Sign up to track competitors, generate AI matrices, and receive strategic advice."}
        </p>
      </div>

      {/* Mode Switcher Tabs */}
      <div className="grid grid-cols-2 p-1 rounded-xl bg-accent border border-border text-xs font-black uppercase tracking-wider">
        <button
          type="button"
          onClick={() => {
            setMode("login");
            setError(null);
          }}
          className={`py-2 rounded-lg transition-all cursor-pointer ${
            mode === "login"
              ? "bg-card text-foreground shadow-sm border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Sign In
        </button>
        <button
          type="button"
          onClick={() => {
            setMode("signup");
            setError(null);
          }}
          className={`py-2 rounded-lg transition-all cursor-pointer ${
            mode === "signup"
              ? "bg-card text-foreground shadow-sm border border-border"
              : "text-muted-foreground hover:text-foreground"
          }`}
        >
          Create Account
        </button>
      </div>

      {/* Status Banners */}
      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/20 text-destructive text-xs font-bold flex items-start gap-2 animate-fade-in">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {successMsg && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Google OAuth Quick Action */}
      <Button
        type="button"
        variant="outline"
        disabled={isGoogleLoading || isSubmitting}
        onClick={handleGoogleLogin}
        className="w-full gap-2.5 rounded-lg font-black h-11 bg-background text-foreground border border-border hover:bg-accent hover:border-primary/40 cursor-pointer text-xs uppercase tracking-wider transition-all shadow-sm flex items-center justify-center"
      >
        {isGoogleLoading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Connecting to Google...</span>
          </>
        ) : (
          <>
            <GoogleIcon className="h-4 w-4 shrink-0" />
            <span>{mode === "login" ? "Sign In with Google" : "Sign Up with Google"}</span>
          </>
        )}
      </Button>

      {/* Visual Divider */}
      <div className="relative flex items-center justify-center my-1">
        <div className="border-t border-border w-full" />
        <span className="bg-card px-3 text-[10px] uppercase tracking-widest text-muted-foreground font-black shrink-0">
          or continue with email
        </span>
      </div>

      {/* Auth Form */}
      <form onSubmit={handleSubmit} className="space-y-4">
        {mode === "signup" && (
          <div className="space-y-1.5">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <User className="h-3 w-3 text-primary" />
              <span>Full Name</span>
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Jane Doe"
              className="w-full h-11 px-3.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
            <Mail className="h-3 w-3 text-primary" />
            <span>Email Address</span>
          </label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@company.com"
            className="w-full h-11 px-3.5 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all"
          />
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between items-center">
            <label className="text-[10px] font-black uppercase tracking-widest text-muted-foreground flex items-center gap-1.5">
              <Lock className="h-3 w-3 text-primary" />
              <span>Password</span>
            </label>
            {mode === "signup" && (
              <span className="text-[9px] text-muted-foreground">Min. 6 characters</span>
            )}
          </div>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full h-11 px-3.5 pr-10 rounded-lg border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-all font-mono"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
        </div>

        <Button
          type="submit"
          disabled={isSubmitting}
          className="w-full gap-2 rounded-lg font-black h-11 bg-primary text-primary-foreground border-2 border-primary/25 cursor-pointer text-xs uppercase tracking-wider hover:bg-primary/90 transition-all mt-2 shadow-sm"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Authenticating...</span>
            </>
          ) : (
            <>
              <span>{mode === "login" ? "Sign In" : "Create Account"}</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </Button>
      </form>

      {/* Security & Verification Footer Note */}
      <div className="pt-2 border-t border-border/60 text-center">
        <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1.5">
          <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
          <span>Secured with Supabase Auth & JWT Sessions</span>
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <main className="min-h-svh flex flex-col bg-background text-foreground paper-grid">
      <Navbar />
      <div className="flex-1 flex items-center justify-center p-4 sm:p-6 pt-20">
        <Suspense
          fallback={
            <div className="p-8 text-center text-muted-foreground flex items-center gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span>Loading authentication workspace...</span>
            </div>
          }
        >
          <LoginFormContent />
        </Suspense>
      </div>
    </main>
  );
}
