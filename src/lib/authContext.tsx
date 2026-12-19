"use client";

import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  useMemo,
} from "react";
import { UserPublic, mapSupabaseUserToPublic } from "@/lib/auth";
import { createClient } from "@/lib/supabase/client";

interface AuthContextType {
  user: UserPublic | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<{ success: boolean; error?: string }>;
  signup: (
    name: string,
    email: string,
    password: string
  ) => Promise<{ success: boolean; error?: string; requiresConfirmation?: boolean }>;
  loginWithGoogle: (redirectUrl?: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserPublic | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const supabase = useMemo(() => createClient(), []);

  const refreshUser = useCallback(async () => {
    try {
      const {
        data: { user: sbUser },
      } = await supabase.auth.getUser();
      setUser(mapSupabaseUserToPublic(sbUser));
    } catch {
      setUser(null);
    } finally {
      setIsLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    // Initial session lookup
    supabase.auth
      .getSession()
      .then(({ data: { session } }) => {
        setUser(mapSupabaseUserToPublic(session?.user));
        setIsLoading(false);
      })
      .catch(() => {
        setIsLoading(false);
      });

    // Subscribe to auth state updates across browser tabs
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT" && typeof window !== "undefined") {
        try {
          localStorage.removeItem("competeintel:recent-memory-influence");
        } catch {}
      }
      setUser(mapSupabaseUserToPublic(session?.user));
      setIsLoading(false);
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [supabase]);

  const login = async (
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      // Execute through the server route to ensure Next.js HTTP-only cookies are synchronized
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data.error || "Login failed. Please check your credentials.",
        };
      }

      if (data.user) {
        setUser(data.user);
      }
      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "A network error occurred. Please try again.",
      };
    }
  };

  const signup = async (
    name: string,
    email: string,
    password: string
  ): Promise<{ success: boolean; error?: string; requiresConfirmation?: boolean }> => {
    try {
      // Execute through the server route to ensure proper cookie setting and Supabase auth
      const res = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        return {
          success: false,
          error: data.error || "Signup failed. Please try again.",
        };
      }

      if (data.user && !data.requiresConfirmation) {
        setUser(data.user);
      }

      return {
        success: true,
        requiresConfirmation: data.requiresConfirmation,
      };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "A network error occurred. Please try again.",
      };
    }
  };

  const loginWithGoogle = async (
    redirectUrl = "/"
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const origin =
        typeof window !== "undefined" ? window.location.origin : "";
      const redirectTo = `${origin}/api/auth/callback?redirect=${encodeURIComponent(
        redirectUrl
      )}`;

      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          queryParams: {
            access_type: "offline",
            prompt: "consent",
          },
        },
      });

      if (error) {
        return {
          success: false,
          error: error.message || "Could not initiate Google authentication.",
        };
      }

      return { success: true };
    } catch (err: any) {
      return {
        success: false,
        error: err?.message || "An unexpected error occurred during Google sign in.",
      };
    }
  };

  const logout = async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      await supabase.auth.signOut();
    } finally {
      if (typeof window !== "undefined") {
        try {
          localStorage.removeItem("competeintel:recent-memory-influence");
          for (let i = localStorage.length - 1; i >= 0; i--) {
            const key = localStorage.key(i);
            if (key && key.startsWith("competeintel:advisor-report:")) {
              localStorage.removeItem(key);
            }
          }
          for (let i = sessionStorage.length - 1; i >= 0; i--) {
            const key = sessionStorage.key(i);
            if (key && key.startsWith("competeintel:advisor-report:")) {
              sessionStorage.removeItem(key);
            }
          }
          window.dispatchEvent(new CustomEvent("competeintel:signed-out"));
          window.dispatchEvent(new CustomEvent("competeintel:audits-updated"));
        } catch {}
      }
      setUser(null);
    }
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, login, signup, loginWithGoogle, logout, refreshUser }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextType {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
