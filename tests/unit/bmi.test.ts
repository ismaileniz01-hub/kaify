import { describe, expect, it } from "vitest";
import { bmiBand, bmiScalePercent, bmiTone, computeBmi } from "@/lib/health/bmi";
import { isApplePrivateRelay } from "@/components/auth/SignupVerifyStep";

describe("BMI", () => {
  it("computes kg/m² to one decimal", () => {
    expect(computeBmi(178, 75)).toBe(23.7);
    expect(computeBmi(160, 90)).toBe(35.2);
  });

  it("rejects out-of-range input", () => {
    expect(computeBmi(Number.NaN, 70)).toBeNaN();
    expect(computeBmi(30, 70)).toBeNaN();
    expect(computeBmi(170, 10)).toBeNaN();
  });

  it("uses the WHO cut-offs and maps them to red / orange / green", () => {
    const cases: Array<[number, string, string]> = [
      [15.9, "very_low", "red"],
      [16, "low", "orange"],
      [18.4, "low", "orange"],
      [18.5, "healthy", "green"],
      [24.9, "healthy", "green"],
      [25, "high", "orange"],
      [29.9, "high", "orange"],
      [30, "very_high", "red"],
    ];
    for (const [bmi, band, tone] of cases) {
      expect(bmiBand(bmi)).toBe(band);
      expect(bmiTone(bmiBand(bmi))).toBe(tone);
    }
  });

  it("clamps the gauge marker to the 15–40 scale", () => {
    expect(bmiScalePercent(10)).toBe(0);
    expect(bmiScalePercent(27.5)).toBe(50);
    expect(bmiScalePercent(55)).toBe(100);
  });
});

describe("Apple Hide My Email", () => {
  it("recognises relay addresses", () => {
    expect(isApplePrivateRelay("y8abc@privaterelay.appleid.com")).toBe(true);
    expect(isApplePrivateRelay(" Y8ABC@PrivateRelay.AppleID.com ")).toBe(true);
    expect(isApplePrivateRelay("someone@icloud.com")).toBe(false);
  });
});
