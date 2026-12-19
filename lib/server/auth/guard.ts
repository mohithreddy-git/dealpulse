import "server-only";
import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getServerEnv } from "@/lib/server/config/env";

export const AUTH_COOKIE_NAME = "dealpulse_session";

function extractHeaderToken(request: NextRequest): string | null {
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    const token = authHeader.slice(7).trim();
    if (token.length > 0) return token;
  }
  const customHeader = request.headers.get("x-dealpulse-token")?.trim();
  if (customHeader && customHeader.length > 0) return customHeader;
  return null;
}

export function timingSafeMatch(expected: string, provided: string): boolean {
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(provided, "utf8");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function isLocalDevelopment(): boolean {
  return process.env.NODE_ENV !== "production";
}

export function isProductionAuthRequired(): boolean {
  return process.env.NODE_ENV === "production";
}

export function createBrowserSessionValue(accessToken: string): string {
  const ttl = getServerEnv().DEALPULSE_SESSION_TTL_SECONDS;
  const expiresAt = Math.floor(Date.now() / 1000) + ttl;
  const payload = `v1.${expiresAt}`;
  const signature = crypto
    .createHmac("sha256", accessToken)
    .update(payload)
    .digest("base64url");
  return `${payload}.${signature}`;
}

export function verifyBrowserSessionValue(
  sessionValue: string | undefined,
): boolean {
  const accessToken = getServerEnv().DEALPULSE_ACCESS_TOKEN;
  if (!accessToken || !sessionValue) return false;

  const match = /^v1\.(\d+)\.([A-Za-z0-9_-]+)$/.exec(sessionValue);
  if (!match) return false;

  const expiresAt = Number(match[1]);
  if (!Number.isFinite(expiresAt) || expiresAt <= Math.floor(Date.now() / 1000)) {
    return false;
  }

  const payload = `v1.${match[1]}`;
  const expected = crypto
    .createHmac("sha256", accessToken)
    .update(payload)
    .digest("base64url");
  return timingSafeMatch(expected, match[2]);
}

export function hasValidBrowserSession(request: NextRequest): boolean {
  return verifyBrowserSessionValue(request.cookies.get(AUTH_COOKIE_NAME)?.value);
}

export function isSameOriginMutation(request: NextRequest): boolean {
  if (!["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return true;
  }

  const origin = request.headers.get("origin")?.trim();
  const referer = request.headers.get("referer")?.trim();
  if (!origin && !referer) return true;

  let requestOrigin: URL;
  let providedOrigin: URL;
  try {
    requestOrigin = new URL(request.url);
    providedOrigin = new URL(origin || referer || "");
  } catch {
    return false;
  }

  return requestOrigin.origin === providedOrigin.origin;
}

/**
 * API authentication using the existing access-token configuration.
 * Header clients retain their Bearer/custom-header behavior. Browser clients
 * use the signed HttpOnly cookie, without a database-backed session.
 */
export function requireApiAuth(request: NextRequest): NextResponse | null {
  const configuredToken = getServerEnv().DEALPULSE_ACCESS_TOKEN;

  if (!configuredToken) {
    if (isProductionAuthRequired()) {
      return NextResponse.json(
        {
          error: "Authentication is not configured.",
          code: "AUTH_NOT_CONFIGURED",
        },
        { status: 503 },
      );
    }
    return null;
  }

  const headerToken = extractHeaderToken(request);
  if (headerToken) {
    if (!timingSafeMatch(configuredToken, headerToken)) {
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

  if (!hasValidBrowserSession(request)) {
    return NextResponse.json(
      {
        error: "Unauthorized. Provide a valid DealPulse access token.",
        code: "UNAUTHORIZED",
      },
      { status: 401 },
    );
  }

  if (!isSameOriginMutation(request)) {
    return NextResponse.json(
      {
        error: "Cross-origin request rejected.",
        code: "CROSS_ORIGIN_REJECTED",
      },
      { status: 403 },
    );
  }

  return null;
}
