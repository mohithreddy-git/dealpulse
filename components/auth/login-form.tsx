"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { LogIn, RefreshCw } from "lucide-react";

export function getSafePostLoginRedirect(candidate: string | null): string {
  if (!candidate) return "/workspace";
  if (
    !candidate.startsWith("/") ||
    candidate.startsWith("//") ||
    candidate.includes("\\") ||
    /\s|[\u0000-\u001f\u007f]/.test(candidate)
  ) {
    return "/workspace";
  }

  try {
    const decoded = decodeURIComponent(candidate);
    if (
      decoded.startsWith("//") ||
      decoded.includes("\\") ||
      /\s|[\u0000-\u001f\u007f]/.test(decoded)
    ) {
      return "/workspace";
    }

    const url = new URL(candidate, "https://dealpulse.local");
    if (url.origin !== "https://dealpulse.local" || !url.pathname.startsWith("/")) {
      return "/workspace";
    }
    return candidate;
  } catch {
    return "/workspace";
  }
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedNext = getSafePostLoginRedirect(searchParams.get("next"));
  const reason = searchParams.get("reason");

  const [token, setToken] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(
    reason === "auth-not-configured"
      ? "Authentication is required in production, but DEALPULSE_ACCESS_TOKEN is not configured."
      : null,
  );

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setError(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }

      router.replace(requestedNext);
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      {error && (
        <div role="alert" className="border border-[#C34B43]/40 bg-[#C34B43]/10 p-3 text-xs text-[#A13730]">
          {error}
        </div>
      )}

      <div>
        <label htmlFor="dealpulse-access-token" className="block text-xs font-semibold mb-1.5">
          DealPulse access token
        </label>
        <input
          id="dealpulse-access-token"
          type="password"
          autoComplete="current-password"
          value={token}
          onChange={(event) => setToken(event.target.value)}
          required
          className="w-full border border-[#DDE0D7] bg-white px-3 py-2.5 text-sm"
        />
      </div>

      <button
        type="submit"
        disabled={submitting || token.trim().length === 0}
        className="inline-flex w-full items-center justify-center gap-2 border border-[#171916] bg-[#C7F36B] px-4 py-2.5 text-sm font-semibold disabled:opacity-55"
      >
        {submitting ? (
          <RefreshCw className="h-4 w-4 animate-spin" aria-hidden="true" />
        ) : (
          <LogIn className="h-4 w-4" aria-hidden="true" />
        )}
        <span>{submitting ? "Signing in..." : "Sign in"}</span>
      </button>
    </form>
  );
}
