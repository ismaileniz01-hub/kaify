/**
 * K-073: the light theme rendered coach replies white on pink and legal and
 * security text at 1.16-2.57:1 contrast. Until it uses semantic tokens it
 * stays off, including for users who saved "light" in an older build.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LIGHT_THEME_ENABLED } from "@/lib/theme-context";

describe("light theme stays off (K-073)", () => {
  it("is not enabled", () => {
    expect(LIGHT_THEME_ENABLED).toBe(false);
  });

  it("a stored or toggled 'light' choice resolves to dark", () => {
    const src = readFileSync(join(process.cwd(), "lib/theme-context.tsx"), "utf8");
    expect(src).toMatch(/return normalizeTheme\(localStorage\.getItem\("kaify-theme"\)\);/);
    expect(src).toMatch(/LIGHT_THEME_ENABLED && value === "light" \? "light" : "dark"/);
    expect(src).toMatch(/setTheme\(normalizeTheme\(t\)\)/);
  });
});
