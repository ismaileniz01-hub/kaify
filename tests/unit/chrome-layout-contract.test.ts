import { globalCss } from "../helpers/css";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { shouldShowBottomNav } from "@/lib/navigation/bottom-nav";

const root = process.cwd();
const read = (path: string) => readFileSync(join(root, path), "utf8");

describe("phase 3–4 chrome contract", () => {
  it("sizes the header as auto / flexible title / auto", () => {
    expect(globalCss()).toContain(
      "grid-template-columns: auto minmax(0, 1fr) auto",
    );
  });

  it("puts gem and freezie in one chip and the leaderboard button beside it", () => {
    const welcome = read("app/(app)/welcome/page.tsx");
    expect(welcome).toContain("<BalanceChip");
    const chip = welcome.indexOf("<BalanceChip");
    const board = welcome.indexOf('href="/leaderboard"');
    expect(board).toBeGreaterThan(chip);
    expect(welcome).toContain('aria-label={t("nav.leaderboard")}');
    // The avatar opens Settings; there is no second menu for the account.
    expect(welcome).toContain('href="/settings"');
    expect(welcome).not.toContain('href: "/leaderboard"');
    expect(welcome).not.toContain("<GemBalance");
    expect(welcome).not.toContain("<FreezieBalance");
    expect(read("app/(app)/streak/page.tsx")).toContain("<BalanceChip");
    expect(read("app/(app)/trophy-road/page.tsx")).toContain("<BalanceChip");
  });

  it("keeps the streak card in stacked zones", () => {
    const card = read("components/StreakCard.tsx");
    // A fixed 360 × 640 story card, scaled to fit the dialog, with the big
    // number sized by its digit count.
    expect(card).toContain("numberSize(streak, style)");
    expect(card).toContain("transform: `scale(${scale})`");
    expect(card).not.toContain("top-[58%]");
    expect(card).not.toContain("text-[120px]");
    expect(card).toContain("footer=");
  });

  it("hides the dock on the account page and scrolls dialogs", () => {
    expect(shouldShowBottomNav("/myaccount")).toBe(false);
    const dialog = read("components/ui/MotionDialog.tsx");
    expect(dialog).toContain("motion-dialog__body");
    expect(dialog).toContain("motion-dialog__footer");
    expect(globalCss()).toContain(
      "max-height: min(90dvh, calc(100dvh - var(--safe-top) - var(--safe-bottom) - 2rem))",
    );
  });

  it("keeps white labels on filled purple actions in the light theme", () => {
    const theme = read("app/light-theme.css");
    expect(theme).toContain(".account-btn--primary");
    expect(theme).toContain("color: #ffffff");
    expect(theme).toContain(".bottom-nav__link--active");
    expect(theme).toContain('[class*="from-purple-"]');
  });
});
