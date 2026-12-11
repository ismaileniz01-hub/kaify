import { describe, expect, it } from "vitest";
import { netOfSteps, stepCalories } from "@/lib/analytics/step-energy";

describe("stepCalories", () => {
  it("scales with steps and weight", () => {
    expect(stepCalories(10000, 70)).toBe(350);
    expect(stepCalories(7412, 66.4)).toBe(246);
  });

  it("assumes 70 kg without a weight and is zero without steps", () => {
    expect(stepCalories(1000, null)).toBe(35);
    expect(stepCalories(0, 80)).toBe(0);
    expect(stepCalories(undefined, 80)).toBe(0);
    expect(stepCalories(-5, 80)).toBe(0);
  });
});

describe("netOfSteps", () => {
  it("takes the walking off the intake, never below zero", () => {
    expect(netOfSteps(1395, 246)).toBe(1149);
    expect(netOfSteps(100, 246)).toBe(0);
    expect(netOfSteps(1395, -10)).toBe(1395);
  });
});
