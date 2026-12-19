import "server-only";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/server/config/env";

function extractToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) return token;
  }
  const customHeader = request.headers.get("x-dealpulse-token")?.trim();
  if (customHeader && customHeader.length > 0) return customHeader;
  return null;
}

function timingSafeMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Optional token-based API guard.
 * When DEALPULSE_ACCESS_TOKEN is unset (default local hackathon workflow), requests pass.
 * When configured, requests must include a matching Bearer or x-dealpulse-token header.
 */
export function requireApiAuth(request: NextRequest): NextResponse | null {
  const configuredToken = getServerEnv().DEALPULSE_ACCESS_TOKEN;
  if (!configuredToken) {
    return null;
  }

  const provided = extractToken(request);
  if (!provided || !timingSafeMatch(configuredToken, provided)) {
    return NextResponse.json(
      {
        error: "Unauthorized. Provide a valid DealPulse access token.",
        code: "UNAUTHORIZED",
      },
      { status: 401 },
    );
  }

  return null;
}
