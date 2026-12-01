/**
 * Every page that middleware serves with the per-request nonce CSP
 * ('strict-dynamic') must render per request; a prerendered copy carries no
 * nonce and the browser blocks all of its scripts (the page never hydrates).
 * Static prerendering is allowed only for marketing paths, which get the
 * nonce-less policy. Regression: /auth/social-complete froze OAuth sign-in.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "fs";
import { join, sep } from "path";
import { describe, expect, it } from "vitest";
import { isMarketingPath } from "@/lib/seo/policy";

const APP = join(process.cwd(), "app");

function pageFiles(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "api") continue;
      out.push(...pageFiles(full));
    } else if (name === "page.tsx") {
      out.push(full);
    }
  }
  return out;
}

function routeOf(file: string): string {
  const segments = file
    .slice(APP.length + 1)
    .split(sep)
    .slice(0, -1)
    .filter((s) => !(s.startsWith("(") && s.endsWith(")")));
  return `/${segments.join("/")}`;
}

function rendersPerRequest(file: string): boolean {
  const dynamicExport = /export const dynamic = ["']force-dynamic["']/;
  let dir = join(file, "..");
  while (dir.startsWith(APP)) {
    for (const name of ["page.tsx", "layout.tsx"]) {
      const candidate = join(dir, name);
      if (existsSync(candidate) && dynamicExport.test(readFileSync(candidate, "utf8"))) return true;
    }
    if (dir === APP) break;
    dir = join(dir, "..");
  }
  return false;
}

function readsRequestData(file: string): boolean {
  // Dynamic segments, searchParams or request APIs also force per-request rendering.
  const src = readFileSync(file, "utf8");
  return file.includes("[") || /searchParams|headers\(\)|cookies\(\)/.test(src) && !src.startsWith('"use client"');
}

describe("pages served with the nonce CSP render per request", () => {
  const offenders = pageFiles(APP)
    .filter((file) => !isMarketingPath(routeOf(file)))
    .filter((file) => !rendersPerRequest(file) && !readsRequestData(file))
    .map(routeOf);

  it("has no prerendered non-marketing page", () => {
    expect(offenders).toEqual([]);
  });

  it("keeps the OAuth return page dynamic", () => {
    expect(rendersPerRequest(join(APP, "auth", "social-complete", "page.tsx"))).toBe(true);
  });
});
