import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { claimArrival } from "@/components/app-ui/ArrivalIntro";

const session = new Map<string, string>();
let reducedMotion = false;

beforeEach(() => {
  session.clear();
  reducedMotion = false;
  vi.stubGlobal("window", {
    matchMedia: () => ({ matches: reducedMotion }),
    sessionStorage: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
    },
  });
});

afterEach(() => vi.unstubAllGlobals());

describe("welcome intro", () => {
  it("plays once each time the app is opened", () => {
    expect(claimArrival()).toBe(true);
    // Back to home in the same launch: no replay.
    expect(claimArrival()).toBe(false);
    session.clear(); // the app is closed and opened again, even the same day
    expect(claimArrival()).toBe(true);
  });

  it("never plays when the device asks for reduced motion", () => {
    reducedMotion = true;
    expect(claimArrival()).toBe(false);
  });
});

describe("launch: intro covers loading", () => {
  it("opens only once home is ready, with a capped wait and no endless tap wait", async () => {
    const { readFileSync } = await import("node:fs");
    const intro = readFileSync("components/app-ui/ArrivalIntro.tsx", "utf8");
    const home = readFileSync("app/(app)/welcome/page.tsx", "utf8");
    expect(intro).toContain("export const MAX_WAIT_MS = 3500");
    expect(intro).toContain("TAP_GRACE_MS");
    expect(home).toContain("ready={homeReady}");
    // A home painted earlier today opens the intro at once, no network wait.
    expect(home).toContain("homePaintIsFromToday()");
    // The server draws the intro backdrop so no empty home flashes first.
    expect(home).toContain('className="arrival-pre"');
  });

  it("the native shell shows the intro backdrop, not the sign-in form, to returning members", async () => {
    const { readFileSync } = await import("node:fs");
    const app = readFileSync("native-app/src/App.tsx", "utf8");
    expect(app).toContain("useState(shouldResumeAtBoot)");
    const boot = app.slice(app.indexOf("SplashScreen.hide"), app.indexOf("kaify_install_id"));
    // The resume happens before the Keychain clear is awaited.
    expect(boot.indexOf("resumeRealKaify()")).toBeLessThan(boot.indexOf("await clearNativeAuthStorage()"));
  });
});
