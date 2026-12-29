/**
 * K-110: globals.css and the marketing styles are split into ordered parts.
 * These read them back as one text, in the order the app loads them, so CSS
 * contract tests do not care which part a rule lives in.
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";

const ROOT = process.cwd();

/** Reads a CSS file with its relative `@import "./x.css"` lines inlined. */
export function readCssWithImports(path: string): string {
  const full = join(ROOT, path);
  const source = readFileSync(full, "utf8");
  return source.replace(/^@import\s+"(\.{1,2}\/[^"]+\.css)";\s*$/gm, (_line, rel: string) =>
    readCssWithImports(join(dirname(path), rel)),
  );
}

/** Every global stylesheet the root layout loads. */
export function globalCss(): string {
  return readCssWithImports("app/globals.css");
}

/** The stylesheets of the public site, in the order its layout imports them. */
export function marketingCss(): string {
  const layout = readFileSync(join(ROOT, "app/(marketing)/layout.tsx"), "utf8");
  const files = [...layout.matchAll(/^import\s+"\.\.\/(styles\/site\/[^"]+\.css)";/gm)].map((m) => `app/${m[1]}`);
  if (files.length === 0) throw new Error("the marketing layout imports none of the site stylesheets");
  return files.map((file) => readFileSync(join(ROOT, file), "utf8")).join("\n");
}
