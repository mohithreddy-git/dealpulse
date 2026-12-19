import { NextRequest, NextResponse } from "next/server";
import {
  AUTH_COOKIE_NAME,
  isProductionAuthRequired,
  isSameOriginMutation,
} from "@/lib/server/auth/guard";

export async function POST(request: NextRequest) {
  if (!isSameOriginMutation(request)) {
    return NextResponse.json(
      { error: "Cross-origin request rejected.", code: "CROSS_ORIGIN_REJECTED" },
      { status: 403 },
    );
  }

  const response = NextResponse.json({ authenticated: false });
  response.cookies.set(AUTH_COOKIE_NAME, "", {
    httpOnly: true,
    secure: isProductionAuthRequired(),
    sameSite: "lax",
    path: "/",
    maxAge: 0,
  });
  return response;
}
