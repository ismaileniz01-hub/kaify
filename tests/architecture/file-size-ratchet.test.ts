/**
 * K-110: globals.css, marketing.css, LiveChatPanel, SignupWizard, StreakRoad
 * and chat.service had grown into god-files (1100-4800 lines). They are split
 * now; this keeps every source file at or under the limit.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
/** Every source file must stay at or under this many lines. */
const MAX_LINES = 900;
// Generated from the database schema.
const SKIP = new Set(["lib/types/database.types.ts"]);

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx|css)$/.test(name)) out.push(relative(ROOT, full).split(sep).join("/"));
  }
  return out;
}

function lineCount(file: string): number {
  return readFileSync(join(ROOT, file), "utf8").split("\n").length - 1;
}

describe("source files do not grow into god-files (K-110)", () => {
  const files = ["app", "components", "lib", "hooks"].flatMap((dir) => sourceFiles(join(ROOT, dir)));

  it(`no source file is over ${MAX_LINES} lines`, () => {
    const over = files
      .filter((file) => !SKIP.has(file))
      .map((file) => ({ file, lines: lineCount(file) }))
      .filter((entry) => entry.lines > MAX_LINES);
    expect(over).toEqual([]);
  });
});
