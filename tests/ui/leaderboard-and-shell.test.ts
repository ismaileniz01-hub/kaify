/**
 * K-071: /leaderboard crashed on a cold load — the public fetch raced the
 * session and an error body was stored as the board.
 * K-072: on laptop heights the phone shell's min-height (844px) beat its
 * max-height (90dvh), pushing the header and back button off-screen.
 */
import { globalCss } from "../helpers/css";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("leaderboard cold load (K-071)", () => {
  const src = read("app/(app)/leaderboard/page.tsx");

  it("waits for the session before fetching", () => {
    expect(src).toMatch(/if \(sessionLoading\) return;/);
    expect(src).toMatch(/\}, \[sessionLoading, isAuthenticated,/);
  });

  it("never stores an error body as the board", () => {
    expect(src).toMatch(/if \(!res\.ok \|\| !isCountryLeaderboardData\(json\)\)/);
    expect(src).toMatch(/if \(!Array\.isArray\(result\?\.leaderboard\)\) throw/);
  });
});

describe("phone shell fits laptop screens (K-072)", () => {
  it("never lets min-height exceed the 90dvh cap", () => {
    const css = globalCss();
    expect(css).not.toMatch(/min-height: 844px;/);
    expect(css).toMatch(/\.phone-shell \{[^}]*min-height: min\(844px, 90dvh\);[^}]*max-height: 90dvh;/);
  });
});
