/**
 * K-119: public images max-age=0, optimizer 60 s, Set-Cookie on static HTML.
 * K-123: notification polling re-rendered every consumer each minute.
 * K-124: 1.7 MB logo and other heavy PNGs.
 * K-125: a chest video that fails left the overlay stuck.
 * K-133: influencer codes were never read at checkout.
 */
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("cache policy (K-119)", () => {
  const config = read("next.config.mjs");

  it("public images are cacheable and the optimizer keeps results a week", () => {
    expect(config).toMatch(/source: "\/:all\*\(png\|jpg\|jpeg\|webp\|avif\|svg\|gif\|ico\|mp4\|webm\)"/);
    expect(config).toMatch(/value: "public, max-age=604800, stale-while-revalidate=86400"/);
    expect(config).toMatch(/minimumCacheTTL: 604800/);
  });

  it("anonymous marketing HTML carries no Set-Cookie", () => {
    const middleware = read("middleware.ts");
    expect(middleware).toMatch(/skipSessionRefresh: true,\s+skipCsrfCookie: true,/);
    expect(middleware).toMatch(/options\?\.skipCsrfCookie\s+\? response\s+: await attachCsrfCookie/);
  });
});

describe("light images (K-124)", () => {
  it("no image the app references from public/ is over 150 KB", () => {
    const referenced = execSync(
      'git grep -h -o -E "/[A-Za-z0-9_./-]+\\.(png|jpg|jpeg|webp)" -- app components lib',
      { encoding: "utf8" },
    )
      .split("\n")
      .filter(Boolean);
    const heavy = [...new Set(referenced)].filter((path) => {
      try {
        return statSync(join(process.cwd(), "public", path)).size > 150 * 1024;
      } catch {
        return false;
      }
    });
    expect(heavy).toEqual([]);
  });
});

describe("notification polling stays quiet (K-123)", () => {
  const source = read("lib/notification-context.tsx");

  it("memoizes the context value", () => {
    expect(source).toMatch(/const value = useMemo\(/);
    expect(source).toMatch(/<NotificationContext\.Provider value=\{value\}>/);
  });

  it("only the first load toggles loading, unchanged polls set no state", () => {
    expect(source).toMatch(/if \(firstLoad\) setLoading\(true\);/);
    expect(source).toMatch(/if \(signature !== lastSignature\.current\) \{/);
  });
});

describe("chest video fallback (K-125)", () => {
  it("finishes on a load error or a refused play", () => {
    const video = read("components/market/ChromaKeyVideo.tsx");
    expect(video).toMatch(/video\.addEventListener\("error", finish\);/);
    expect(video.match(/void video\.play\(\)\.catch\(finish\);/g)?.length).toBe(2);
    expect(video).toMatch(/if \(finished\) return;/);
  });
});

describe("influencer codes are attributed (K-133)", () => {
  it("checkout looks up an active code and records it in the metadata", () => {
    const route = read("app/api/billing/checkout/route.ts");
    expect(route).toMatch(/\.from\("influencer_codes"\)[\s\S]{0,120}\.eq\("code", discountCode\.toUpperCase\(\)\)\s+\.eq\("is_active", true\)/);
    expect(route).toMatch(/\.\.\.\(influencerCode \? \{ influencer_code: influencerCode \} : \{\}\)/);
  });
});
