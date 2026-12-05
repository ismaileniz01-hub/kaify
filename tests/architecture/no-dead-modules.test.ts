/**
 * K-105: 40 files (2,500+ lines) in lib/ and components/ were reachable only
 * from tests: "paper controls" that looked like protections but never ran.
 * Every module must be reachable from a real entry point (an app route,
 * middleware, instrumentation, the Next/Capacitor config or the native shell).
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const EXTENSIONS = [".ts", ".tsx", ".js", ".mjs", ".cjs", "/index.ts", "/index.tsx", "/index.js"];
const norm = (p: string) => p.split(sep).join("/");

function walk(dir: string, out: string[] = []): string[] {
  if (!existsSync(dir)) return out;
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.(tsx?|mjs|cjs|js)$/.test(name) && !name.endsWith(".d.ts")) out.push(norm(full));
  }
  return out;
}

function resolveImport(from: string, spec: string): string | null {
  let base: string;
  if (spec.startsWith("@/")) base = norm(join(ROOT, spec.slice(2)));
  else if (spec.startsWith(".")) base = norm(resolve(dirname(from), spec));
  else return null;
  if (existsSync(base) && statSync(base).isFile()) return base;
  for (const ext of EXTENSIONS) if (existsSync(base + ext)) return base + ext;
  return null;
}

function reachable(): Set<string> {
  const entries = [
    ...walk(join(ROOT, "app")),
    ...walk(join(ROOT, "native-app", "src")),
    ...[
      "middleware.ts",
      "instrumentation.ts",
      "instrumentation-client.ts",
      "sentry.edge.config.ts",
      "sentry.server.config.ts",
      "next.config.mjs",
      "capacitor.config.ts",
    ].map((file) => norm(join(ROOT, file))),
  ];
  const seen = new Set<string>();
  const stack = [...entries];
  while (stack.length) {
    const file = stack.pop()!;
    if (seen.has(file) || !existsSync(file)) continue;
    seen.add(file);
    const source = readFileSync(file, "utf8");
    const specs = ts.preProcessFile(source, true, true).importedFiles.map((i) => i.fileName);
    for (const match of source.matchAll(/import\(\s*["'`]([^"'`]+)["'`]\s*\)/g)) specs.push(match[1]!);
    for (const spec of specs) {
      const target = resolveImport(file, spec);
      if (target && !seen.has(target)) stack.push(target);
    }
  }
  return seen;
}

describe("no module is reachable only from tests (K-105)", () => {
  it("every lib/, components/ and hooks/ file is used by the app", () => {
    const live = reachable();
    const dead = ["lib", "components", "hooks"]
      .flatMap((dir) => walk(join(ROOT, dir)))
      .filter((file) => !live.has(file))
      .map((file) => file.replace(`${norm(ROOT)}/`, ""));
    expect(dead).toEqual([]);
  }, 60_000);
});
