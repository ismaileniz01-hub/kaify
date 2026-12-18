import { describe, expect, it } from "vitest";
import { isUnder18 } from "@/lib/date-utils";

describe("isUnder18", () => {
  const now = new Date("2026-12-18T12:00:00Z");

  it("is true until the 18th birthday", () => {
    expect(isUnder18("2008-12-19", now)).toBe(true);
    expect(isUnder18("2010-01-01", now)).toBe(true);
  });

  it("is false from the 18th birthday on", () => {
    expect(isUnder18("2008-12-18", now)).toBe(false);
    expect(isUnder18("1990-05-05", now)).toBe(false);
  });

  it("treats a missing or unreadable date as an adult", () => {
    expect(isUnder18(null, now)).toBe(false);
    expect(isUnder18(undefined, now)).toBe(false);
    expect(isUnder18("not a date", now)).toBe(false);
  });
});
