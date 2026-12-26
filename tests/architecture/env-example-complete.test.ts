/**
 * K-108: .env.example lacked Firebase, reCAPTCHA, the app URL and 17 AI
 * variables, and listed two nothing reads. Every variable the code reads must
 * be documented; platform-set ones may appear in a comment.
 */
import { execFileSync, execSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const RUNTIME_ONLY = new Set(["CI", "NODE_ENV", "NEXT_RUNTIME", "VITEST"]);

const example = readFileSync(".env.example", "utf8");
const documented = new Set([...example.matchAll(/^([A-Z][A-Z0-9_]+)=/gm)].map((m) => m[1]));

function readInCode(): string[] {
  const out = execFileSync(
    "git",
    [
      "grep",
      "-ohE",
      String.raw`process\.env\.[A-Z0-9_]+|process\.env\["[A-Z0-9_]+"\]|env(Bool|Flag|Int|Num)\("[A-Z0-9_]+"`,
      "--",
      "lib",
      "app",
      "components",
      "middleware.ts",
      "instrumentation*.ts",
      "sentry*.ts",
      "next.config.mjs",
      "capacitor.config.ts",
    ],
    { encoding: "utf8" },
  );
  return [...new Set(out.match(/[A-Z][A-Z0-9_]{2,}/g) ?? [])];
}

describe(".env.example is complete (K-108)", () => {
  it("documents every variable the code reads", () => {
    const missing = readInCode().filter((name) => !RUNTIME_ONLY.has(name) && !example.includes(name));
    expect(missing).toEqual([]);
  });

  it("lists no variable nothing reads", () => {
    // The weights of the form check are megabytes of base64 and hold no names.
    const everywhere = execSync("git grep -h -o -E \"[A-Z][A-Z0-9_]{2,}\" -- lib app components middleware.ts scripts next.config.mjs capacitor.config.ts .github \":(exclude)lib/form-judge/models\"", {
      encoding: "utf8",
    });
    const used = new Set(everywhere.split("\n"));
    expect([...documented].filter((name) => !used.has(name))).toEqual([]);
  });
});
