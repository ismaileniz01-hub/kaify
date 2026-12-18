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
