import { describe, expect, it } from "vitest";
import {
  aggregatedBucketSteps,
  localDateKeyFromIso,
  stepReadWindow,
} from "@/lib/health/aggregate-samples";
import { availabilityStatus, interpretStepAuthorization } from "@/lib/native/health-steps";

describe("step authorization", () => {
  it("treats an explicit denial as denied", () => {
    expect(
      interpretStepAuthorization({ readDenied: ["steps"], readAuthorized: [] }),
    ).toBe(false);
  });

  it("treats an explicit grant as connected", () => {
    expect(
      interpretStepAuthorization({ readAuthorized: ["steps"], readDenied: [] }),
    ).toBe(true);
  });

  it("treats an empty HealthKit or Health Connect status as not determined", () => {
    expect(interpretStepAuthorization({ readAuthorized: [], readDenied: [] })).toBeNull();
  });
});

describe("availability", () => {
  it("offers Health Connect from Google Play on Android instead of a dead end", () => {
    expect(availabilityStatus("android", { available: false, reason: "Health Connect needs an update." })).toBe(
      "needs_install",
    );
    expect(availabilityStatus("ios", { available: false })).toBe("unavailable");
    expect(availabilityStatus("ios", { available: true })).toBe("ok");
    expect(availabilityStatus("android", undefined)).toBe("unknown");
  });
});

describe("step read window", () => {
  it("ends at the next local midnight so today is inside an exclusive range", () => {
    const timeZone = "Europe/Istanbul";
    const now = new Date("2026-09-27T12:00:00.000Z");
    const range = stepReadWindow(now, timeZone);
    expect(range.startKey).toBe("2026-09-21");
    expect(range.startIso).toBe("2026-09-20T21:00:00.000Z");
    expect(range.endIso).toBe("2026-09-27T21:00:00.000Z");
    expect(localDateKeyFromIso(range.endIso, timeZone)).toBe("2026-09-28");
    expect(range.endIso > now.toISOString()).toBe(true);
  });
});

describe("aggregated day buckets", () => {
  it("prefers the total over a zero primary value", () => {
    expect(aggregatedBucketSteps([{ value: 0, values: { sum: 4200 } }])).toBe(4200);
  });

  it("adds the two buckets of a 25-hour DST day", () => {
    expect(aggregatedBucketSteps([{ value: 9000 }, { value: 300 }])).toBe(9300);
  });

  it("reads an empty day as zero and a missing result as unknown", () => {
    expect(aggregatedBucketSteps([])).toBe(0);
    expect(aggregatedBucketSteps(undefined)).toBeNull();
  });

  it("caps a day at 100000", () => {
    expect(aggregatedBucketSteps([{ value: 250_000 }])).toBe(100_000);
  });
});
