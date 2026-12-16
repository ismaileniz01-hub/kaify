import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { linesOf } from "@/lib/form-coach/body-lines";
import { SIGNALS } from "@/lib/form-coach/signals";
import type { SignalId } from "@/lib/form-coach/types";

const plugin = {
  prepare: vi.fn(async () => ({ value: true })),
  speak: vi.fn(async () => undefined),
  stop: vi.fn(async () => undefined),
};
const isPluginAvailable = vi.fn(() => true);
vi.mock("@capacitor/core", () => ({ Capacitor: { isPluginAvailable }, registerPlugin: () => plugin }));

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
const { createVoice } = await import("@/lib/form-coach/voice");

afterEach(() => vi.clearAllMocks());

describe("voice of the live form check", () => {
  it("speaks through the phone app, corrections before counts", async () => {
    const voice = createVoice("tr");
    await vi.waitFor(() => expect(plugin.prepare).toHaveBeenCalledWith({ lang: "tr" }));
    await Promise.resolve();
    voice.rep(3);
    voice.correction("Sırtını düz tut.");
    expect(plugin.speak.mock.calls).toEqual([
      [{ text: "3", urgent: false }],
      [{ text: "Sırtını düz tut.", urgent: true }],
    ]);
    voice.mute(true);
    expect(plugin.stop).toHaveBeenCalled();
    voice.correction("x");
    expect(plugin.speak).toHaveBeenCalledTimes(2);
    voice.close();
  });

  it("stays silent instead of failing when an older app has no voice", () => {
    isPluginAvailable.mockReturnValueOnce(false);
    const voice = createVoice("tr");
    expect(() => voice.correction("x")).not.toThrow();
    voice.close();
  });

  it("is registered in the Android app", () => {
    expect(read("android/app/src/main/java/org/kaifyai/app/SpeakPlugin.java")).toContain('@CapacitorPlugin(name = "Speak")');
    expect(read("android/app/src/main/java/org/kaifyai/app/MainActivity.java")).toContain("registerPlugin(SpeakPlugin.class);");
    expect(read("android/app/src/main/AndroidManifest.xml")).toContain("android.intent.action.TTS_SERVICE");
  });
});

describe("red lines", () => {
  it("know a body part for every number, on both sides", () => {
    for (const signal of Object.keys(SIGNALS) as SignalId[]) {
      for (const side of ["left", "right"] as const) {
        const lines = linesOf(signal, side);
        expect(lines.length, signal).toBeGreaterThan(0);
        for (const [a, b] of lines) expect(a >= 7 && b <= 32 && a !== b, `${signal} ${a}-${b}`).toBe(true);
      }
    }
  });
});
