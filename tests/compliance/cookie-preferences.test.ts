/**
 * K-081: a cookie choice could not be changed or withdrawn, "Manage
 * preferences" only linked to the policy page, and the Global Privacy
 * Control promise in the cookie policy was not in the code.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

function stubBrowser(gpc: boolean) {
  const store = new Map<string, string>();
  const events: string[] = [];
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => store.set(k, v),
    removeItem: (k: string) => store.delete(k),
  });
  vi.stubGlobal("navigator", { globalPrivacyControl: gpc });
  vi.stubGlobal("window", {
    dispatchEvent: (e: Event) => {
      events.push(e.type);
      return true;
    },
  });
  return events;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("cookie consent honors Global Privacy Control (K-081)", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("GPC keeps analytics off even after an earlier accept", async () => {
    stubBrowser(true);
    const c = await import("@/lib/legal/cookie-consent");
    c.writeCookieConsent("accepted");
    expect(c.hasAnalyticsConsent()).toBe(false);
    // No banner nagging: GPC already answered for optional cookies.
    expect(c.hasCookieConsentChoice()).toBe(true);
  });

  it("without GPC an accept turns analytics on and a later reject withdraws it", async () => {
    stubBrowser(false);
    const c = await import("@/lib/legal/cookie-consent");
    expect(c.hasCookieConsentChoice()).toBe(false);
    c.writeCookieConsent("accepted");
    expect(c.hasAnalyticsConsent()).toBe(true);
    c.writeCookieConsent("rejected");
    expect(c.hasAnalyticsConsent()).toBe(false);
  });

  it("the preferences panel can be reopened", async () => {
    const events = stubBrowser(false);
    const c = await import("@/lib/legal/cookie-consent");
    c.openCookiePreferences();
    expect(events).toEqual([c.OPEN_COOKIE_PREFERENCES_EVENT]);
  });
});

describe("cookie preferences UI (K-081)", () => {
  const banner = read("components/consent/CookieConsentBanner.tsx");

  it("'Manage preferences' opens controls instead of linking away", () => {
    expect(banner).not.toMatch(/href=\{COOKIES_PATH\}[\s\S]{0,300}cookies\.banner\.manage/);
    expect(banner).toMatch(/onClick=\{openPrefs\}[\s\S]{0,300}cookies\.banner\.manage/);
    expect(banner).toContain('data-testid="cookie-preferences"');
  });

  it("the banner reopens on the preferences event", () => {
    expect(banner).toMatch(/addEventListener\(OPEN_COOKIE_PREFERENCES_EVENT/);
  });

  it.each(["components/landing/LandingFooter.tsx", "components/legal/CookiePolicyContent.tsx"])(
    "%s offers the preferences button",
    (file) => {
      expect(read(file)).toContain("<CookiePreferencesButton");
    },
  );

  it("withdrawing consent unloads the scripts that already ran", () => {
    expect(read("components/consent/OptionalAnalytics.tsx")).toMatch(
      /if \(!next && document\.getElementById\("sender-net"\)\) \{\s*window\.location\.reload\(\)/,
    );
  });
});
