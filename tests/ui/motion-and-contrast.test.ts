/**
 * K-126: reduced motion left 11 endless landing animations running, and two
 *        box-shadow loops repainted every frame.
 * K-127: white text on #a855f7 / emerald-600 / purple-500 fell below 4.5:1.
 */
import { globalCss, marketingCss } from "../helpers/css";
import { readFileSync } from "node:fs";
import { execSync } from "node:child_process";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
const contrastWithWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

describe("reduced motion (K-126)", () => {
  it("stops every animation and transition, not a hand-picked list", () => {
    const css = globalCss();
    const block = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(block).toMatch(/\*,\s+\*::before,\s+\*::after \{\s+animation-duration: 0\.01ms !important;\s+animation-iteration-count: 1 !important;\s+transition-duration: 0\.01ms !important;/);
  });

  it("no endless box-shadow animation on the landing page", () => {
    const css = marketingCss();
    expect(css).not.toMatch(/landing-panel-glow|landing-pillar-breathe/);
  });
});

describe("text contrast on dark buttons (K-127)", () => {
  it("every stop of the landing CTA gradient passes 4.5:1 with white", () => {
    const css = marketingCss();
    const rule = css.slice(css.indexOf(".landing-btn--primary {"), css.indexOf(".landing-btn--primary:hover"));
    const gradient = rule.slice(rule.indexOf("linear-gradient("));
    const stops = [...gradient.slice(0, gradient.indexOf(";")).matchAll(/#[0-9a-f]{6}/gi)].map((m) => m[0]);
    expect(stops.length).toBeGreaterThanOrEqual(3);
    for (const hex of stops) expect(contrastWithWhite(hex)).toBeGreaterThanOrEqual(4.5);
  });

  it("cookie Accept and purple buttons use the darker shades", () => {
    expect(contrastWithWhite("#047857")).toBeGreaterThanOrEqual(4.5); // emerald-700
    expect(contrastWithWhite("#9333ea")).toBeGreaterThanOrEqual(4.5); // purple-600
    expect(read("components/consent/CookieConsentBanner.tsx")).not.toMatch(/[\s"]bg-emerald-600 /);
    const offenders = execSync('git grep -n "bg-purple-500" -- "*.tsx"', { encoding: "utf8" })
      .split("\n")
      .filter((line) => line.includes("text-white") && /[\s"'`]bg-purple-500(?![/\d])/.test(line));
    expect(offenders).toEqual([]);
  });
});
