import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  createBrowserSessionValue,
  isProductionAuthRequired,
  isSameOriginMutation,
  timingSafeMatch,
  AUTH_COOKIE_NAME,
} from "@/lib/server/auth/guard";
import { getServerEnv } from "@/lib/server/config/env";

const loginSchema = z.object({
  token: z.string().trim().min(1, "Access token is required"),
});

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected.", code: "CROSS_ORIGIN_REJECTED" },
      { status: 403 },
    );
  }

  const configuredToken = getServerEnv().DEALPULSE_ACCESS_TOKEN;
  if (!configuredToken) {
    if (isProductionAuthRequired()) {
      return NextResponse.json(
        { error: "Authentication is not configured.", code: "AUTH_NOT_CONFIGURED" },
        { status: 503 },
      );
    }

    return NextResponse.json({ authenticated: true, mode: "development" });
  }

  try {
    const body = await request.json();
    const parsed = loginSchema.parse(body);

    if (!timingSafeMatch(configuredToken, parsed.token)) {
      return NextResponse.json(
        { error: "Invalid access token.", code: "UNAUTHORIZED" },
        { status: 401 },
      );
    }

    const ttl = getServerEnv().DEALPULSE_SESSION_TTL_SECONDS;
    const response = NextResponse.json({ authenticated: true, mode: "browser" });
    response.cookies.set(AUTH_COOKIE_NAME, createBrowserSessionValue(configuredToken), {
      httpOnly: true,
      secure: isProductionAuthRequired(),
      sameSite: "lax",
      path: "/",
      maxAge: ttl,
    });
    return response;
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json(
        { error: "Validation failed", code: "VALIDATION_ERROR", issues: error.issues },
        { status: 400 },
      );
    }

    return NextResponse.json(
      { error: "Invalid JSON body.", code: "INVALID_JSON" },
      { status: 400 },
    );
  }
}
