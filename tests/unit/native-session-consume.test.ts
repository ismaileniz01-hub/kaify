import { beforeEach, describe, expect, it, vi } from "vitest";

const setSession = vi.fn();
const withCookies = vi.fn((response: unknown) => response);

vi.mock("@/lib/supabase/route-handler", () => ({
  createRouteHandlerSupabase: () => ({
    supabase: { auth: { setSession } },
    withCookies,
  }),
}));

vi.mock("@/lib/api/rate-guard", () => ({
  enforcePublicRateLimit: vi.fn(),
}));

vi.mock("@/lib/api-security", () => ({
  getClientIP: () => "127.0.0.1",
}));

import { NextRequest } from "next/server";
import { issueNativeHandoffTicket } from "@/lib/auth/native-handoff-ticket";
import { GET } from "@/app/api/auth/session/native-consume/route";

/** The Kaify app's WebView (capacitor.config.ts appendUserAgent). */
const APP_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 KaifyNative";

describe("native session consume (document GET)", () => {
  beforeEach(() => {
    setSession.mockReset();
    withCookies.mockClear();
    withCookies.mockImplementation((response: unknown) => response);
  });

  it("returns HTML that embeds tokens so iOS can store them without Set-Cookie", async () => {
    setSession.mockResolvedValue({ error: null });
    const ticket = await issueNativeHandoffTicket({
      accessToken: "a".repeat(24),
      refreshToken: "r".repeat(16),
    });
    const request = new NextRequest(
      `https://kaifyai.org/api/auth/session/native-consume?ticket=${encodeURIComponent(ticket)}`,
      { headers: { "user-agent": APP_UA } },
    );
    const response = await GET(request);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/html");
    const html = await response.text();
    expect(html).toContain("kaify-native-handoff");
    expect(html).toContain("a".repeat(24));
    expect(html).toContain("r".repeat(16));
    expect(html).toContain("/welcome?native_handoff=1");
    expect(setSession).toHaveBeenCalledWith({
      access_token: "a".repeat(24),
      refresh_token: "r".repeat(16),
    });
    const bearer = response.cookies.get("kaify_native_bearer");
    expect(bearer?.value).toBeTruthy();
  });

  it("returns iOS users to the Capacitor login shell when the ticket is missing", async () => {
    const request = new NextRequest(
      "https://kaifyai.org/api/auth/session/native-consume",
      {
        headers: {
          "user-agent": APP_UA,
        },
      },
    );
    const response = await GET(request);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe(
      "capacitor://localhost/?signed_out=1",
    );
    expect(setSession).not.toHaveBeenCalled();
  });

  it("does not sign an ordinary browser into the ticket's account (K-015)", async () => {
    setSession.mockResolvedValue({ error: null });
    const ticket = await issueNativeHandoffTicket({
      accessToken: "b".repeat(24),
      refreshToken: "s".repeat(16),
    });
    const url = `https://kaifyai.org/api/auth/session/native-consume?ticket=${encodeURIComponent(ticket)}`;
    const browser = await GET(
      new NextRequest(url, {
        headers: {
          "user-agent":
            "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1",
        },
      }),
    );
    expect(browser.status).toBe(303);
    expect(browser.headers.get("location")).toBe("https://kaifyai.org/login?native_session=0");
    expect(setSession).not.toHaveBeenCalled();
    expect(browser.cookies.get("kaify_native_bearer")).toBeUndefined();

    // The ticket was not burned: the app itself can still use it.
    const app = await GET(new NextRequest(url, { headers: { "user-agent": APP_UA } }));
    expect(app.status).toBe(200);
  });
});
