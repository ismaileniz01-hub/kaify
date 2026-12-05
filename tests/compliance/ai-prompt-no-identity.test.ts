import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * K-066: the weekly council and team chat put the user's display name next
 * to health data in prompts sent to DeepSeek (China). Prompt-building code
 * must not read identity fields at all, so a name or email cannot reach a
 * model provider by accident.
 */
const ROOT = process.cwd();

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((entry) => {
    const p = join(dir, entry);
    if (statSync(p).isDirectory()) return walk(p);
    return /\.tsx?$/.test(p) ? [p] : [];
  });
}

const allLibAndApi = [...walk(join(ROOT, "lib")), ...walk(join(ROOT, "app/api"))];
const promptFiles = new Set<string>([
  ...walk(join(ROOT, "lib/kaios")),
  ...walk(join(ROOT, "lib/ai")),
  // Anything that calls the model router builds a prompt.
  ...allLibAndApi.filter((p) => /from "@\/lib\/ai\/model-router"/.test(readFileSync(p, "utf8"))),
]);

const IDENTITY = /display_name|full_name|first_name|last_name|["'`]email["'`]|\.email\b/;

describe("AI prompts carry no user identity (K-066)", () => {
  it("covers the known prompt builders", () => {
    const rel = [...promptFiles].map((p) => relative(ROOT, p).replace(/\\/g, "/"));
    expect(rel).toContain("lib/kaios/council/turns.ts");
    expect(rel).toContain("lib/services/team-chat.service.ts");
  });

  it.each([...promptFiles].map((p) => [relative(ROOT, p).replace(/\\/g, "/")]))(
    "%s does not read name or email",
    (rel) => {
      const src = readFileSync(join(ROOT, rel), "utf8");
      expect(src.match(IDENTITY)?.[0] ?? null).toBeNull();
    },
  );
});
