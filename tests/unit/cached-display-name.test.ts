import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearCachedDisplayName,
  nameFromAccessToken,
  readCachedDisplayName,
  writeCachedDisplayName,
} from "@/lib/session/cached-display-name";
import { typedRevealStep, prefersReducedMotion } from "@/lib/chat/typed-reveal";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, v),
    removeItem: (k: string) => void map.delete(k),
  };
}

const b64url = (o: unknown) =>
  Buffer.from(JSON.stringify(o)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

afterEach(() => vi.unstubAllGlobals());

describe("cached display name", () => {
  it("stores a trimmed name, skips placeholders, clears it", () => {
    vi.stubGlobal("localStorage", memoryStorage());
    writeCachedDisplayName("  Deniz ");
    expect(readCachedDisplayName()).toBe("Deniz");
    writeCachedDisplayName("Joe");
    writeCachedDisplayName("   ");
    expect(readCachedDisplayName()).toBe("Deniz");
    clearCachedDisplayName();
    expect(readCachedDisplayName()).toBe("");
  });

  it("survives a storage that throws (private mode)", () => {
    const boom = () => {
      throw new Error("denied");
    };
    vi.stubGlobal("localStorage", { getItem: boom, setItem: boom, removeItem: boom });
    expect(readCachedDisplayName()).toBe("");
    expect(() => writeCachedDisplayName("Deniz")).not.toThrow();
    expect(() => clearCachedDisplayName()).not.toThrow();
  });

  it("reads the name from an access token's metadata", () => {
    const token = (meta: unknown) => `h.${b64url({ user_metadata: meta })}.s`;
    expect(nameFromAccessToken(token({ display_name: " Ada " }))).toBe("Ada");
    expect(nameFromAccessToken(token({ full_name: "Ada L" }))).toBe("Ada L");
    expect(nameFromAccessToken(token({ name: "A" }))).toBe("A");
    expect(nameFromAccessToken(token({}))).toBe("");
    expect(nameFromAccessToken(null)).toBe("");
    expect(nameFromAccessToken("nodot")).toBe("");
    expect(nameFromAccessToken("h.%%%.s")).toBe("");
  });
});

describe("typed reveal", () => {
  it("catches up in about 14 steps, at least 3 characters at a time", () => {
    expect(typedRevealStep(10, 10)).toBe(0);
    expect(typedRevealStep(12, 10)).toBe(0);
    expect(typedRevealStep(0, 2)).toBe(2);
    expect(typedRevealStep(0, 10)).toBe(3);
    expect(typedRevealStep(0, 140)).toBe(10);
  });

  it("reads the reduced-motion preference", () => {
    expect(prefersReducedMotion()).toBe(false);
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    expect(prefersReducedMotion()).toBe(true);
  });
});
