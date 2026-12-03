/**
 * K-019: Supabase auth cookies are Secure in production, SameSite=Lax, and
 * live no longer than the app's session cap (not @supabase/ssr's 400 days).
 */
import { readFileSync } from "fs";
import { join } from "path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SESSION_MAX_AGE_DAYS } from "@/lib/auth/session-max-age";
import { supabaseCookieOptions } from "@/lib/supabase/cookie-options";

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("supabaseCookieOptions", () => {
  it("is Secure, Lax and capped at the session max age in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(supabaseCookieOptions()).toEqual({
      path: "/",
      sameSite: "lax",
      secure: true,
      maxAge: SESSION_MAX_AGE_DAYS * 24 * 60 * 60,
    });
  });

  it("allows plain-http cookies only outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(supabaseCookieOptions().secure).toBe(false);
  });

  it("is passed to every Supabase SSR client", () => {
    for (const file of [
      "lib/supabase/client.ts",
      "lib/supabase/middleware.ts",
      "lib/supabase/route-handler.ts",
      "lib/supabase/server.ts",
    ]) {
      const source = readFileSync(join(process.cwd(), file), "utf8");
      expect(source, file).toContain("cookieOptions: supabaseCookieOptions()");
    }
  });
});
