/**
 * K-089: the post-login redirect must stay on this origin, including forms a
 * URL parser rewrites (tab/newline are dropped, backslash means slash).
 */
import { describe, expect, it } from "vitest";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";

const ORIGIN = "https://kaifyai.org";

/** Where a browser or `new URL(path, origin)` would actually go. */
function resolved(path: string): string {
  return new URL(path, ORIGIN).origin;
}

describe("sanitizeAuthRedirect", () => {
  it.each([
    "/\t/evil.example",
    "/\n/evil.example",
    "/\r\n/evil.example",
    "/\\evil.example",
    "/\\/evil.example",
    "//evil.example",
    "https://evil.example",
    "javascript:alert(1)",
    "evil.example",
  ])("keeps %j on this origin", (next) => {
    const out = sanitizeAuthRedirect(next, "/welcome");
    expect(resolved(out)).toBe(ORIGIN);
    expect(out).toBe("/welcome");
  });

  it("keeps ordinary in-app paths with query and hash", () => {
    expect(sanitizeAuthRedirect("/checkout?plan=pro&interval=monthly")).toBe(
      "/checkout?plan=pro&interval=monthly",
    );
    expect(sanitizeAuthRedirect("/settings#security")).toBe("/settings#security");
  });

  it("falls back on empty input", () => {
    expect(sanitizeAuthRedirect(null, "/home")).toBe("/home");
    expect(sanitizeAuthRedirect("", "/home")).toBe("/home");
  });
});
