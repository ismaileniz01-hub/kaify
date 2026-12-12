import { describe, expect, it } from "vitest";
import { isLowEndDevice } from "@/lib/perf-tier";

describe("perf tier", () => {
  it("treats phones with 2 GB or less, or four cores or fewer, as low-end", () => {
    expect(isLowEndDevice({ deviceMemory: 2, hardwareConcurrency: 8 })).toBe(true);
    expect(isLowEndDevice({ deviceMemory: 1 })).toBe(true);
    expect(isLowEndDevice({ hardwareConcurrency: 4 })).toBe(true);
  });

  it("runs everything on capable phones and when the browser says nothing", () => {
    expect(isLowEndDevice({ deviceMemory: 4, hardwareConcurrency: 8 })).toBe(false);
    expect(isLowEndDevice({ hardwareConcurrency: 6 })).toBe(false); // an iPhone reports no memory
    expect(isLowEndDevice({})).toBe(false);
  });
});
