"use client";

import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useAuth } from "@/lib/authContext";
import { Button } from "@/components/ui/button";
import {
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
  CheckCircle2,
  X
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

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  title?: string;
  subtitle?: string;
}

export default function AuthModal({
  isOpen,
  onClose,
  onSuccess,
  title = "Sign In to Run Audit",
  subtitle = "Please sign in or create an account to start competitor discovery and run intelligence audits."
}: AuthModalProps) {
  const { login, signup, loginWithGoogle } = useAuth();

  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Reset form states when modal opens
  useEffect(() => {
    if (isOpen) {
      setError(null);
      setSuccessMsg(null);
      setIsSubmitting(false);
      setIsGoogleLoading(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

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
          setSuccessMsg(
            "Account created. Please check your email inbox to verify, then sign in."
          );
          setMode("login");
          return;
        }
        setSuccessMsg("Account created successfully. Launching audit...");
        setTimeout(() => {
          onSuccess();
        }, 400);
      } else {
        const result = await login(email.trim(), password);
        if (!result.success) {
          setError(result.error || "Invalid email or password.");
          return;
        }
        setSuccessMsg("Signed in successfully. Launching audit...");
        setTimeout(() => {
          onSuccess();
        }, 400);
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleGoogleLogin = async () => {
    setError(null);
    setSuccessMsg(null);
    setIsGoogleLoading(true);

    try {
      const result = await loginWithGoogle("/?new=1");
      if (!result.success) {
        setError(result.error || "Failed to initiate Google sign in.");
        setIsGoogleLoading(false);
      }
    } catch (err: any) {
      setError(err?.message || "An unexpected error occurred connecting to Google.");
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-background/80 backdrop-blur-md animate-fade-in">
      {/* Click-outside backdrop */}
      <div className="fixed inset-0" onClick={onClose} />

      <motion.div
        initial={{ opacity: 0, scale: 0.98, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.98, y: 8 }}
        transition={{ duration: 0.15, ease: "easeOut" }}
        className="relative z-10 w-full max-w-sm rounded-lg border border-border bg-card p-6 space-y-4"
      >
        {/* Close Button */}
        <button
          type="button"
          onClick={onClose}
          className="group absolute top-4 right-4 p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-120 active:scale-[0.96] cursor-pointer focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
          aria-label="Close modal"
        >
          <X className="h-4 w-4 transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-90" />
        </button>

        {/* Header */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-2">
            <BrandLogo className="h-4 w-4 text-foreground" />
            <span className="font-serif-header font-semibold text-xs text-foreground tracking-tight">
              CompeteIntel
            </span>
          </div>
          <h2 className="font-serif-header text-lg font-semibold text-foreground tracking-tight">
            {title}
          </h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {subtitle}
          </p>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 p-1 rounded-full border border-border bg-muted/40 text-xs">
          <button
            type="button"
            onClick={() => {
              setMode("login");
              setError(null);
            }}
            className={`py-1.5 rounded-full text-xs transition-all duration-120 cursor-pointer font-medium active:scale-[0.98] ${
              mode === "login"
                ? "bg-[#D95D39] text-[#FAF6F0] shadow-2xs"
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
            className={`py-1.5 rounded-full text-xs transition-all duration-120 cursor-pointer font-medium active:scale-[0.98] ${
              mode === "signup"
                ? "bg-[#D95D39] text-[#FAF6F0] shadow-2xs"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Create account
          </button>
        </div>

        {/* Status Banners */}
        {error && (
          <div className="p-2.5 rounded-md bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {successMsg && (
          <div className="p-2.5 rounded-md bg-accent border border-border text-foreground text-xs flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Google OAuth Button */}
        <Button
          type="button"
          variant="outline"
          disabled={isGoogleLoading || isSubmitting}
          onClick={handleGoogleLogin}
          className="group w-full gap-2 h-9 rounded-md text-xs font-medium cursor-pointer active:scale-[0.98] transition-all duration-120 hover:border-foreground/20"
        >
          {isGoogleLoading ? (
            <>
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              <span>Connecting to Google...</span>
            </>
          ) : (
            <>
              <GoogleIcon className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover:scale-110" />
              <span>{mode === "login" ? "Continue with Google" : "Sign up with Google"}</span>
            </>
          )}
        </Button>

        {/* Visual Divider */}
        <div className="relative flex items-center justify-center my-1">
          <div className="border-t border-border w-full" />
          <span className="bg-card px-2 text-[11px] text-muted-foreground shrink-0">
            or continue with email
          </span>
        </div>

        {/* Auth Form */}
        <form onSubmit={handleSubmit} className="space-y-3">
          {mode === "signup" && (
            <div className="space-y-1">
              <label className="text-xs text-muted-foreground block">
                Full name
              </label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                className="w-full h-8.5 px-2.5 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:border-foreground/30 transition-all duration-120"
              />
            </div>
          )}

          <div className="space-y-1">
            <label className="text-xs text-muted-foreground block">
              Email address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@company.com"
              className="w-full h-8.5 px-2.5 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:border-foreground/30 transition-all duration-120"
            />
          </div>

          <div className="space-y-1">
            <div className="flex justify-between items-center">
              <label className="text-xs text-muted-foreground block">
                Password
              </label>
              {mode === "signup" && (
                <span className="text-[10px] text-muted-foreground">Min. 6 characters</span>
              )}
            </div>
            <div className="relative">
              <input
                type={showPassword ? "text" : "password"}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-8.5 px-2.5 pr-8 rounded-md border border-border bg-background text-foreground text-xs placeholder:text-muted-foreground/60 focus:outline-none focus:ring-1 focus:ring-ring focus:border-foreground/30 transition-all duration-120 font-mono"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-all duration-120 active:scale-[0.90] cursor-pointer"
              >
                {showPassword ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full gap-2 h-9 rounded-full bg-[#D95D39] hover:bg-[#C24E2C] text-[#FAF6F0] text-xs font-medium mt-1 cursor-pointer active:scale-[0.98] transition-all duration-120 shadow-xs"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>Signing in...</span>
              </>
            ) : (
              <span>{mode === "login" ? "Sign in" : "Create account"}</span>
            )}
          </Button>
        </form>
      </motion.div>
    </div>
  );
}
