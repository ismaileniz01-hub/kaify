/**
 * K-110: a few files grew into god-files (globals.css, LiveChatPanel,
 * SignupWizard, StreakRoad). Splitting them is UI work that needs a visual
 * check on device, so for now this stops them and every other source file
 * from growing. When one is split, lower or drop its entry.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
/** New and ordinary files must stay under this many lines. */
const DEFAULT_MAX = 900;
/** Known large files: today's size is the ceiling. */
const KNOWN: Record<string, number> = {
  "app/globals.css": 4791,
  "app/styles/marketing.css": 1705,
  "components/chat/LiveChatPanel.tsx": 1466,
  "components/auth/SignupWizard.tsx": 1290,
  "components/StreakRoad.tsx": 1175,
  "lib/services/chat.service.ts": 1108,
};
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

  it(`no other source file is over ${DEFAULT_MAX} lines`, () => {
    const over = files
      .filter((file) => !SKIP.has(file) && !(file in KNOWN))
      .map((file) => ({ file, lines: lineCount(file) }))
      .filter((entry) => entry.lines > DEFAULT_MAX);
    expect(over).toEqual([]);
  });

  it.each(Object.entries(KNOWN))("%s stays at or under %i lines", (file, max) => {
    expect(lineCount(file)).toBeLessThanOrEqual(max);
  });
});
