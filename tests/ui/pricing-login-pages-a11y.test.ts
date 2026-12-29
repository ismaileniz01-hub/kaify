/**
 * K-128: /pricing had aria-label on plain spans (aria-prohibited-attr), a
 *        table that scrolled only with a mouse, and unnamed duplicate navs.
 * K-129: the login had no <form>, lost focus on errors, used 14 px inputs
 *        (iOS zoom), small targets and 13x13 checkboxes.
 * K-130: every product page had the same title, two H1s on library pages,
 *        and some pages had no <main>.
 */
import { globalCss, marketingCss } from "../helpers/css";
import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import siteEn from "@/lib/lang/site/en.json";
import siteTr from "@/lib/lang/site/tr.json";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("/pricing accessibility (K-128)", () => {
  const table = read("components/site/pricing/PlanTable.tsx");

  it("check / dash icons are images with names", () => {
    expect(table).toMatch(
      /<span role="img" aria-label=\{t\(value \? "pricing\.included" : "pricing\.not_included"\)\}>/,
    );
  });

  it("the comparison table is a focusable, named region", () => {
    for (const source of [table, read("components/site/home/Compare.tsx")]) {
      expect(source).toMatch(/role="region" aria-labelledby="[a-z]+-title" tabIndex=\{0\}/);
    }
    expect(marketingCss()).toMatch(/\.site :is\([^)]*\[tabindex="0"\]\):focus-visible \{[^}]*outline: 3px solid/);
  });

  it("header and footer navs have distinct names", () => {
    // The bar and the phone menu hold the same links; only one of them is shown.
    expect(read("components/site/SiteNav.tsx").match(/<nav aria-label=\{t\("landing\.nav\.label"\)\}/g)?.length).toBe(2);
    expect(read("components/site/SiteFooter.tsx")).toMatch(/aria-label=\{t\("landing\.footer\.nav_label"\)\}/);
    for (const dict of [siteEn, siteTr] as Record<string, string>[]) {
      expect(dict["landing.nav.label"]).toBeTruthy();
      expect(dict["landing.footer.nav_label"]).not.toBe(dict["landing.nav.label"]);
    }
  });
});

describe("login form (K-129)", () => {
  const login = read("components/auth/KaiEmailLogin.tsx");
  const css = read("components/kai-stage/kai-stage.css");

  it("both steps are real forms with submit buttons", () => {
    expect(login.match(/<form\s+noValidate/g)?.length).toBe(2);
    expect(login.match(/type="submit"/g)?.length).toBe(2);
  });

  it("moves focus to the error message", () => {
    expect(login).toMatch(/if \(error\) errorRef\.current\?\.focus\(\);/);
    expect(login).toMatch(/ref=\{errorRef\}[^>]*role="alert"[^>]*tabIndex=\{-1\}/);
    // Both steps render the same error box.
    expect(login.match(/\{errorBox/g)?.length).toBe(2);
  });

  it("inputs are 16 px, helper text at least 12 px, small controls 44 px", () => {
    expect(css).toMatch(/\.kstage \.f input\{[^}]*font:450 16px/);
    expect(css).toMatch(/\.kstage \.hint\{[^}]*font-size:12\.5px/);
    expect(css).toContain(".kstage .backbtn,.kstage .link,.kstage .resend button{min-height:44px}");
  });

  it("native checkboxes are 20 px", () => {
    expect(globalCss()).toMatch(/:where\(input\[type="checkbox"\]\) \{\s+width: 1\.25rem;\s+height: 1\.25rem;/);
  });
});

describe("page titles, one H1, a main landmark (K-130)", () => {
  it("each product route sets its own title", () => {
    for (const route of ["analytics", "chat", "leaderboard", "library", "messages", "settings", "streak", "trophy-road", "welcome"]) {
      const layout = `app/(app)/${route}/layout.tsx`;
      expect(existsSync(join(process.cwd(), layout))).toBe(true);
      expect(read(layout)).toMatch(/title: ".+ — Kaify Ai"/);
    }
  });

  it("library pages keep their own H1 and the header title is not a second one", () => {
    expect(read("components/navigation/AppHeader.tsx")).toMatch(/<TitleTag className="m-0 text-inherit">/);
    for (const page of ["library/page.tsx", "library/gym/page.tsx", "library/home/page.tsx"]) {
      expect(read(`app/(app)/${page}`)).toMatch(/<AppHeader\s+titleAs="p"/);
    }
  });

  it("pages that had no <main> now have one", () => {
    // Settings screens share one frame, so the landmark is there once for all.
    expect(read("components/settings/SettingsKit.tsx").match(/<main /g)).toHaveLength(1);
    for (const page of ["page", "profile/page", "security/page", "notifications/page"]) {
      expect(read(`app/(app)/settings/${page}.tsx`)).toMatch(/<SettingsPage/);
    }
    for (const screen of ["AdminHome", "AdminUsers", "AdminUserPage", "AdminInbox", "AdminTicket"]) {
      expect(read(`components/admin/${screen}.tsx`)).toMatch(/<SettingsPage/);
    }
  });
});
