import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";

import { langFromRequest } from "@/lib/i18n/request-lang";
import { WRITTEN_HEADER, publicPath, writtenPath } from "@/lib/i18n/written-pages";
import { middleware } from "@/middleware";

const ask = (path: string, headers: Record<string, string>) =>
  middleware(new NextRequest(`https://kaifyai.org${path}`, { headers }));

describe("the language of a request", () => {
  it("follows the reader's own choice before the device", () => {
    expect(langFromRequest("tr", "en-US,en;q=0.9")).toBe("tr");
    expect(langFromRequest("nonsense", "tr-TR,tr;q=0.9,en;q=0.8")).toBe("tr");
    expect(langFromRequest(null, "en;q=0.5,tr;q=0.9")).toBe("tr");
  });

  it("is English when nothing usable is asked for", () => {
    expect(langFromRequest(null, null)).toBe("en");
    expect(langFromRequest("%E0%A4%A", "*")).toBe("en");
  });
});

describe("inner addresses of the written pages", () => {
  it("keeps English and unknown pages where they are", () => {
    expect(writtenPath("/pricing", "en")).toBeNull();
    expect(writtenPath("/welcome", "tr")).toBeNull();
    expect(writtenPath("/", "tr")).toBe("/l/tr");
    expect(writtenPath("/pricing", "tr")).toBe("/l/tr/pricing");
  });

  it("leads a typed inner address back to the public one", () => {
    expect(publicPath("/l/tr/pricing")).toBe("/pricing");
    expect(publicPath("/l/tr")).toBe("/");
    expect(publicPath("/l/tr/../../evil")).toBe("/");
    expect(publicPath("/legal")).toBeNull();
  });
});

describe("middleware", () => {
  it("answers a Turkish reader with the Turkish page at the same address", async () => {
    const response = await ask("/pricing?renew=1", { "accept-language": "tr-TR,tr;q=0.9" });
    expect(new URL(response.headers.get("x-middleware-rewrite")!).pathname).toBe("/l/tr/pricing");
    expect(new URL(response.headers.get("x-middleware-rewrite")!).search).toBe("?renew=1");
    expect(response.headers.get("vary")).toMatch(/Accept-Language, Cookie/);
    expect(response.headers.get("set-cookie")).toBeNull();
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
  });

  it("leaves English readers on the prerendered page", async () => {
    const response = await ask("/pricing", { "accept-language": "en-GB" });
    expect(response.headers.get("x-middleware-rewrite")).toBeNull();
    // A shared cache must never hand one reader's language to the next.
    expect(response.headers.get("cache-control")).toBe("private, no-cache");
    expect(response.headers.get("vary")).toMatch(/Accept-Language, Cookie/);
  });

  it("redirects a typed inner address once, and never its own rewrite", async () => {
    const typed = await ask("/l/tr/pricing", {});
    expect(typed.status).toBe(308);
    expect(new URL(typed.headers.get("location")!).pathname).toBe("/pricing");
    const own = await ask("/l/tr/pricing", { [WRITTEN_HEADER]: "1" });
    expect(own.headers.get("location")).toBeNull();
  });
});
