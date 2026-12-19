import { NextResponse, type NextRequest } from "next/server";
import {
  hasValidBrowserSession,
  isProductionAuthRequired,
} from "@/lib/server/auth/guard";
import { getServerEnv } from "@/lib/server/config/env";

export function proxy(request: NextRequest) {
  const accessToken = getServerEnv().DEALPULSE_ACCESS_TOKEN;

  if (!isProductionAuthRequired()) {
    return NextResponse.next();
  }

  if (!accessToken) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("reason", "auth-not-configured");
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return NextResponse.redirect(loginUrl);
  }

  if (hasValidBrowserSession(request)) {
    return NextResponse.next();
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("next", request.nextUrl.pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: [
    "/workspace/:path*",
    "/deals/:path*",
    "/interactions/:path*",
    "/intelligence/:path*",
    "/memory/:path*",
    "/settings/:path*",
  ],
};
