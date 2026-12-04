/**
 * K-043: Supabase reads that drop `error` turn a database failure into "no
 * data". For allergies and health conditions that means the coach answers
 * as if the user had none. Two guards:
 *  1. every read of those columns goes through readSafetyProfile;
 *  2. a ratchet: the number of reads that ignore `error` and of writes whose
 *     result is discarded may only go down. New code checks its errors.
 */
import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const ROOT = process.cwd();

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name === "lang") continue;
    const p = join(dir, name);
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") && name !== "database.types.ts") out.push(p);
  }
  return out;
}

const FILES = [...sources(join(ROOT, "lib")), ...sources(join(ROOT, "app"))].map((p) => ({
  path: relative(ROOT, p).replace(/\\/g, "/"),
  src: readFileSync(p, "utf8").replace(/\r\n/g, "\n"),
}));

/** Lowered by hand when unchecked calls are fixed; never raise it. */
const MAX_UNCHECKED_READS = 72;
const MAX_DISCARDED_WRITES = 24;

describe("Supabase errors are not ignored (K-043)", () => {
  it("allergies / health_conditions are only read through readSafetyProfile", () => {
    const offenders: string[] = [];
    for (const { path, src } of FILES) {
      if (path === "lib/kaios/context/safety-profile.ts") continue;
      const re = /\.select\(\s*"[^"]*\b(allergies|health_conditions)\b[^"]*"/g;
      for (let m = re.exec(src); m; m = re.exec(src)) {
        const before = src.slice(Math.max(0, m.index - 300), m.index);
        if (!before.includes("readSafetyProfile(")) {
          offenders.push(`${path}:${src.slice(0, m.index).split("\n").length}`);
        }
      }
    }
    expect(offenders).toEqual([]);
  });

  it("reads that drop `error` do not grow", () => {
    const n = FILES.reduce(
      (sum, { src }) => sum + (src.match(/const \{ data(?:: [A-Za-z_]+)? \} = await/g)?.length ?? 0),
      0,
    );
    expect(n).toBeLessThanOrEqual(MAX_UNCHECKED_READS);
  });

  it("writes whose result is discarded do not grow", () => {
    const n = FILES.reduce(
      (sum, { src }) =>
        sum +
        (src.match(/^\s*await (?:admin|supabase|client|db)\s*$|^\s*await (?:admin|supabase|client)\.from\(/gm)?.length ??
          0),
      0,
    );
    expect(n).toBeLessThanOrEqual(MAX_DISCARDED_WRITES);
  });
});
