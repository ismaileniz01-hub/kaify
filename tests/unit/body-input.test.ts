import { describe, expect, it } from "vitest";
import { formatHeight, formatWeight, parseHeight, parseWeight } from "@/lib/profile/body-input";

describe("height and weight typed by a member", () => {
  it("keeps the decimals whichever mark the language uses", () => {
    expect(parseWeight("74,5", "metric")).toBe(74.5);
    expect(parseWeight("74.5 kg", "metric")).toBe(74.5);
  });

  it("reads pounds as pounds, not as kilograms", () => {
    expect(parseWeight("165", "imperial")).toBe(74.8);
    expect(parseWeight("165 lbs", "imperial")).toBe(74.8);
  });

  it("reads feet and inches", () => {
    for (const text of ["5'10\"", "5 ft 10 in", "5’10”", "5 10"]) {
      expect(parseHeight(text, "imperial"), text).toBe(178);
    }
    expect(parseHeight("6'", "imperial")).toBe(183);
    expect(parseHeight("5'14\"", "imperial")).toBeNull();
  });

  it("reads centimetres and metres", () => {
    expect(parseHeight("171", "metric")).toBe(171);
    expect(parseHeight("1,71", "metric")).toBe(171);
  });

  it("refuses what is no height or weight instead of guessing", () => {
    for (const text of ["", "abc", "12", "999", "17 1 cm"]) expect(parseHeight(text, "metric"), text).toBeNull();
    for (const text of ["", "abc", "5", "7000"]) expect(parseWeight(text, "metric"), text).toBeNull();
  });

  it("shows a stored value in the member's units and reads it back the same", () => {
    expect(formatHeight(178, "imperial")).toBe("5'10\"");
    expect(formatWeight(66.4, "metric", "tr-TR")).toBe("66,4");
    for (let cm = 140; cm <= 210; cm++) {
      expect(Math.abs((parseHeight(formatHeight(cm, "imperial"), "imperial") as number) - cm)).toBeLessThanOrEqual(1);
    }
    for (let kg = 40; kg <= 150; kg += 0.5) {
      expect(parseWeight(formatWeight(kg, "imperial", "en-US"), "imperial")).toBeCloseTo(kg, 0);
    }
  });
});
