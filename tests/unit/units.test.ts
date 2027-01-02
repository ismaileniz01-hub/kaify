/** The unit chosen in Settings reaches the workout screens and the coaches; storage stays in kilograms. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { splitStableUserState } from "@/lib/kaios/compiler/prompt";
import { formatLoad, LOAD_MAX, loadIn, loadLabel, loadToKg, weightIn } from "@/lib/units";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("loads in the member's unit", () => {
  it("every load in pounds survives saving and reading back", () => {
    for (let lb = 0; lb <= LOAD_MAX.imperial; lb += 2.5) expect(loadIn(loadToKg(lb, "imperial"), "imperial")).toBe(lb);
    expect(loadToKg(LOAD_MAX.imperial, "imperial")).toBeLessThanOrEqual(500);
  });

  it("reads as a round figure, and kilograms stay as they were", () => {
    expect(formatLoad(20, "imperial")).toBe("44 lb");
    expect(formatLoad(22.5, "metric")).toBe("22.5 kg");
    expect(formatLoad(loadToKg(45, "imperial"), "metric")).toBe("20.4 kg");
    expect(loadToKg(62.5, "metric")).toBe(62.5);
    expect(Math.round(weightIn(1000, "imperial"))).toBe(2205);
  });

  it("changes the unit in a label, whatever the script", () => {
    expect(loadLabel("Weight (kg)", "imperial")).toBe("Weight (lb)");
    expect(loadLabel("\u91cd\u91cf\uff08\u516c\u65a4\uff09", "imperial")).toBe("\u91cd\u91cf(lb)");
    expect(loadLabel("Weight (kg)", "metric")).toBe("Weight (kg)");
  });

  it("no workout screen writes kilograms by itself", () => {
    for (const file of ["workout/WorkoutRunner", "workout/WorkoutResult", "library/WorkoutPlanCard", "library/ExerciseDetailSheet"]) {
      expect(read(`components/${file}.tsx`), file).not.toMatch(/\} kg`|"kg"/);
    }
  });
});

describe("coaches know the unit", () => {
  it("tells them about pounds only when the member chose them", () => {
    const imperial = formatTrustedProfileContext({ weightKg: 80, unitSystem: "imperial" });
    expect(imperial).toContain("weight_kg: 80; preferred_units: imperial");
    expect(formatTrustedProfileContext({ weightKg: 80, unitSystem: "metric" })).not.toContain("preferred_units");
  });

  it("the line reaches the prompt whole, in the part that rarely changes", () => {
    const { stable, live } = splitStableUserState(formatTrustedProfileContext({ weightKg: 80, unitSystem: "imperial" }));
    expect(stable).toMatch(/preferred_units: imperial \(answer in lb .* 1 kg = 2\.2 lb\)/);
    expect(live).not.toContain("preferred_units");
  });

  it("chat, team meeting and photo comments all ask for the setting", () => {
    for (const file of ["services/chat-reply-context", "services/analysis.service", "kaios/council/turns"]) {
      expect(read(`lib/${file}.ts`), file).toContain('"primary_goal, unit_system"');
    }
  });
});
