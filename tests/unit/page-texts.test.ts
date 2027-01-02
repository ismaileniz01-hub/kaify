import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";

import { describe, expect, it } from "vitest";

import { PAGE_TEXTS, pageTexts } from "@/lib/i18n/page-texts";
import en from "@/lib/lang/en.json";

const ROOT = process.cwd();
const KEYS = Object.keys(en);

/** Shown only after a click, when the whole dictionary has long arrived. */
const LATER = /^(settings\.step_up|errors)\./;

function resolve(from: string, spec: string): string | null {
  const base = spec.startsWith("@/") ? join(ROOT, spec.slice(2)) : spec.startsWith(".") ? join(dirname(from), spec) : null;
  if (!base) return null;
  const tries = [base, `${base}.tsx`, `${base}.ts`, join(base, "index.tsx"), join(base, "index.ts")];
  return tries.find((path) => /\.tsx?$/.test(path) && existsSync(path) && statSync(path).isFile()) ?? null;
}

/** Every text key in the files a page is made of, `${…}` parts included. */
function keysUsedBy(entries: string[]): Set<string> {
  const seen = new Set<string>();
  const used = new Set<string>();
  const queue = entries.map((entry) => join(ROOT, entry));
  while (queue.length) {
    const file = queue.pop()!;
    if (seen.has(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    for (const [, spec] of source.matchAll(/^(?:import|export)\s(?!type\b)[^;]*?from\s+"([^"]+)"/gm)) {
      const next = resolve(file, spec!);
      if (next) queue.push(next);
    }
    for (const [, spec] of source.matchAll(/\bimport\("([^"]+)"\)/g)) {
      const next = resolve(file, spec!);
      if (next) queue.push(next);
    }
    if (!file.endsWith(".tsx")) continue;
    for (const [, literal] of source.matchAll(/["'`]([a-z][\w$.{}[\]]*\.[\w$.{}[\]]+)["'`]/g)) {
      const pattern = literal!.split(/\$\{[^}]*\}/).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("[\\w-]+");
      const exact = new RegExp(`^${pattern}$`);
      KEYS.filter((key) => exact.test(key)).forEach((key) => used.add(key));
    }
  }
  return used;
}

const missing = (page: keyof typeof PAGE_TEXTS, entries: string[]) =>
  [...keysUsedBy(entries)].filter((key) => !PAGE_TEXTS[page].test(key) && !LATER.test(key)).sort();

describe("texts written into the public pages", () => {
  it("holds every text of the marketing pages", () => {
    const pages = ["", "pricing/", "checkout/", "checkout/trial/", "privacy/", "terms/", "refund/", "cookies/", "kvkk/", "disclaimer/", "delete-account/"];
    expect(missing("marketing", ["app/(marketing)/layout.tsx", ...pages.map((page) => `app/(marketing)/${page}page.tsx`)])).toEqual([]);
  });

  it("holds every text of the sign-up and login pages", () => {
    expect(missing("auth", ["app/(app)/signup/page.tsx", "app/(app)/login/(form)/page.tsx"])).toEqual([]);
  });

  it("sends nothing for English and only differing texts otherwise", async () => {
    expect(await pageTexts("en", "marketing")).toBeUndefined();
    const texts = (await pageTexts("tr", "marketing"))!;
    expect(texts["landing.nav.pricing"]).toBeTruthy();
    expect(Object.entries(texts).filter(([key, text]) => (en as Record<string, string>)[key] === text)).toEqual([]);
  });
});
