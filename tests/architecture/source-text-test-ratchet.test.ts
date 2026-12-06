/**
 * K-053: dozens of test files only grepped product source text, so a green
 * run said little about behaviour. Converted ones run the code now (for
 * example tests/compliance/health-consent-routes.test.ts and
 * tests/unit/stream-coach-reply.test.ts). This ratchet keeps the number of
 * source-text-only test files from growing: convert one, then lower CEILING.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const CEILING = 22;
const ROOT = process.cwd();

function testFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) testFiles(full, out);
    else if (name.endsWith(".test.ts")) out.push(relative(ROOT, full).split(sep).join("/"));
  }
  return out;
}

/** Reads product files by path and never imports or runs product code. */
export function isSourceTextOnly(source: string): boolean {
  const readsProductSource =
    /readFileSync|readSrc\(|source\(/.test(source) &&
    /["'`](lib|app|components|native-app|hooks)\/[^"'`]+\.(ts|tsx|mjs)["'`]/.test(source);
  // Type-only imports are erased at runtime, so they run nothing.
  const withoutTypeImports = source.replace(/import\s+type\s[^;]*?from\s*["'][^"']+["'];?/g, "");
  const runsProductCode =
    /(from\s+|import\()\s*["']@\/(lib|app|components|native-app|hooks)\//.test(withoutTypeImports) ||
    // PGlite tests run the real migrations.
    /bootSupabaseLike\(/.test(source);
  return readsProductSource && !runsProductCode;
}

describe("source-text-only tests do not grow (K-053)", () => {
  it(`at most ${CEILING} test files only grep product source`, () => {
    // Ratchets (file size, service-role use, this one) measure the codebase
    // on purpose; they make no claim about behaviour.
    const offenders = testFiles(join(ROOT, "tests")).filter(
      (file) => !file.endsWith("-ratchet.test.ts") && isSourceTextOnly(readFileSync(join(ROOT, file), "utf8")),
    );
    expect(offenders.length, offenders.join("\n")).toBeLessThanOrEqual(CEILING);
  });

  it("the classifier tells grep tests from behaviour tests", () => {
    expect(isSourceTextOnly('const s = readFileSync("lib/a.ts", "utf8"); expect(s).toContain("x");')).toBe(true);
    expect(isSourceTextOnly('import { f } from "@/lib/a";\nreadFileSync("lib/a.ts");')).toBe(false);
    expect(isSourceTextOnly('const { f } = await import("@/lib/a"); readFileSync("lib/a.ts");')).toBe(false);
    expect(isSourceTextOnly('import { f } from "@/lib/a"; f();')).toBe(false);
    expect(isSourceTextOnly('import type { T } from "@/lib/a";\nreadFileSync("lib/a.ts");')).toBe(true);
  });
});
