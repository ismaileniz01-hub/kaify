/**
 * SEC-001: a push notification click must only open a same-origin page.
 * K-105: these cases used to run against a TypeScript copy that nothing
 * shipped; they now run the guard inside the service worker users get.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const ORIGIN = "https://kaifyai.org";
const FALLBACK = "/welcome";

function loadServiceWorkerGuard(origin: string): (candidate: unknown) => string {
  const source = readFileSync(join(process.cwd(), "public", "sw.js"), "utf8");
  const self = { location: { origin }, addEventListener: () => undefined };
  const factory = new Function("self", `${source}\nreturn resolveSafeNotificationUrl;`);
  return factory(self) as (candidate: unknown) => string;
}

const resolve = loadServiceWorkerGuard(ORIGIN);

describe("service worker notification URL guard (SEC-001)", () => {
  it("allows same-origin relative and absolute URLs", () => {
    expect(resolve("/welcome")).toBe("/welcome");
    expect(resolve("/chat/kai?x=1")).toBe("/chat/kai?x=1");
    expect(resolve("https://kaifyai.org/settings")).toBe("/settings");
  });

  it("rejects external and protocol-relative destinations", () => {
    expect(resolve("https://evil.example/phish")).toBe(FALLBACK);
    expect(resolve("//evil.example/x")).toBe(FALLBACK);
  });

  it("rejects script and data schemes", () => {
    expect(resolve("javascript:alert(1)")).toBe(FALLBACK);
    expect(resolve(" JavaScript:alert(1)")).toBe(FALLBACK);
    expect(resolve("data:text/html,hi")).toBe(FALLBACK);
  });

  it("rejects malformed URLs and missing values", () => {
    expect(resolve("https://")).toBe(FALLBACK);
    expect(resolve("")).toBe(FALLBACK);
    expect(resolve(null)).toBe(FALLBACK);
    expect(resolve(undefined)).toBe(FALLBACK);
    expect(resolve(42)).toBe(FALLBACK);
  });
});
