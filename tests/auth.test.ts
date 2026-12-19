import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { proxy } from "@/proxy";
import { POST as loginPost } from "@/app/api/auth/login/route";
import { POST as logoutPost } from "@/app/api/auth/logout/route";
import { GET as healthGet } from "@/app/api/health/route";
import { GET as dealsGet } from "@/app/api/deals/route";
import {
  AUTH_COOKIE_NAME,
  createBrowserSessionValue,
  requireApiAuth,
} from "@/lib/server/auth/guard";

const originalNodeEnv = process.env.NODE_ENV;

function setNodeEnv(value: string): void {
  (process.env as Record<string, string | undefined>).NODE_ENV = value;
}

beforeEach(() => {
  delete process.env.DEALPULSE_ACCESS_TOKEN;
  delete process.env.DEALPULSE_SESSION_TTL_SECONDS;
  setNodeEnv("test");
});

afterEach(() => {
  setNodeEnv(originalNodeEnv ?? "test");
  delete process.env.DEALPULSE_ACCESS_TOKEN;
  delete process.env.DEALPULSE_SESSION_TTL_SECONDS;
});

describe("Phase 1 authentication", () => {
  it("keeps development usable without credentials", async () => {
    setNodeEnv("development");
    delete process.env.DEALPULSE_ACCESS_TOKEN;

    const apiResponse = requireApiAuth(
      new NextRequest("http://localhost/api/deals"),
    );
    expect(apiResponse).toBeNull();

    const healthResponse = await healthGet();
    expect(healthResponse.status).toBe(200);

    const loginResponse = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: "unused-in-development" }),
      }),
    );
    expect(loginResponse.status).toBe(200);
  });

  it("fails production API and page authentication closed without a token", () => {
    setNodeEnv("production");
    delete process.env.DEALPULSE_ACCESS_TOKEN;

    const apiRequest = new NextRequest("http://localhost/api/deals");
    const apiResponse = requireApiAuth(apiRequest);
    expect(apiResponse?.status).toBe(503);

    for (const pathname of [
      "/workspace",
      "/deals",
      "/deals/deal-helios-grid",
      "/interactions",
      "/intelligence",
      "/memory",
      "/settings",
    ]) {
      const pageResponse = proxy(
        new NextRequest(`http://localhost${pathname}`),
      );
      expect(pageResponse.status).toBe(307);
      expect(pageResponse.headers.get("location")).toContain("/login");
    }
  });

  it("preserves bearer-token and x-dealpulse-token API authentication", () => {
    setNodeEnv("production");
    process.env.DEALPULSE_ACCESS_TOKEN = "correct-token";

    const bearer = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        headers: { Authorization: "Bearer correct-token" },
      }),
    );
    expect(bearer).toBeNull();

    const custom = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        headers: { "x-dealpulse-token": "correct-token" },
      }),
    );
    expect(custom).toBeNull();

    const wrongBearer = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        headers: { Authorization: "Bearer wrong-token" },
      }),
    );
    expect(wrongBearer?.status).toBe(401);

    const missing = requireApiAuth(
      new NextRequest("http://localhost/api/deals"),
    );
    expect(missing?.status).toBe(401);
  });

  it("creates, verifies, and clears a signed browser session", async () => {
    setNodeEnv("production");
    process.env.DEALPULSE_ACCESS_TOKEN = "browser-token";

    const loginResponse = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({ token: "browser-token" }),
      }),
    );
    expect(loginResponse.status).toBe(200);

    const setCookie = loginResponse.headers.get("set-cookie") ?? "";
    expect(setCookie).toContain(`${AUTH_COOKIE_NAME}=`);
    expect(setCookie).toContain("HttpOnly");
    expect(setCookie.toLowerCase()).toContain("samesite=lax");
    expect(setCookie).toContain("Secure");

    const sessionValue = createBrowserSessionValue("browser-token");
    const protectedResponse = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        headers: {
          Cookie: `${AUTH_COOKIE_NAME}=${sessionValue}`,
        },
      }),
    );
    expect(protectedResponse).toBeNull();

    const pageResponse = proxy(
      new NextRequest("http://localhost/workspace", {
        headers: {
          Cookie: `${AUTH_COOKIE_NAME}=${sessionValue}`,
        },
      }),
    );
    expect(pageResponse.status).toBe(200);

    const logoutResponse = await logoutPost(
      new NextRequest("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { Origin: "http://localhost" },
      }),
    );
    expect(logoutResponse.status).toBe(200);
    expect(logoutResponse.headers.get("set-cookie") ?? "").toContain("Max-Age=0");
  });

  it("rejects invalid browser sessions and cross-origin cookie mutations", () => {
    setNodeEnv("production");
    process.env.DEALPULSE_ACCESS_TOKEN = "browser-token";

    const invalid = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        headers: { Cookie: `${AUTH_COOKIE_NAME}=invalid` },
      }),
    );
    expect(invalid?.status).toBe(401);

    const sessionValue = createBrowserSessionValue("browser-token");
    const crossOrigin = requireApiAuth(
      new NextRequest("http://localhost/api/deals", {
        method: "POST",
        headers: {
          Cookie: `${AUTH_COOKIE_NAME}=${sessionValue}`,
          Origin: "https://evil.example",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({}),
      }),
    );
    expect(crossOrigin?.status).toBe(403);

    const pageResponse = proxy(
      new NextRequest("http://localhost/workspace", {
        headers: { Cookie: `${AUTH_COOKIE_NAME}=invalid` },
      }),
    );
    expect(pageResponse.status).toBe(307);
  });

  it("rejects invalid login and logout cross-origin mutations", async () => {
    setNodeEnv("production");
    process.env.DEALPULSE_ACCESS_TOKEN = "browser-token";

    const invalidLogin = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "http://localhost",
        },
        body: JSON.stringify({ token: "wrong-token" }),
      }),
    );
    expect(invalidLogin.status).toBe(401);

    const evilLogin = await loginPost(
      new NextRequest("http://localhost/api/auth/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Origin: "https://evil.example",
        },
        body: JSON.stringify({ token: "browser-token" }),
      }),
    );
    expect(evilLogin.status).toBe(403);

    const evilLogout = await logoutPost(
      new NextRequest("http://localhost/api/auth/logout", {
        method: "POST",
        headers: { Origin: "https://evil.example" },
      }),
    );
    expect(evilLogout.status).toBe(403);
  });

  it("keeps /api/health public and existing API JSON behavior", async () => {
    setNodeEnv("production");
    process.env.DEALPULSE_ACCESS_TOKEN = "browser-token";

    const healthResponse = await healthGet();
    expect(healthResponse.status).toBe(200);

    const dealsResponse = await dealsGet(
      new NextRequest("http://localhost/api/deals"),
    );
    expect(dealsResponse.status).toBe(401);
  });
});
