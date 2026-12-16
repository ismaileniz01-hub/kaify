import { describe, expect, it } from "vitest";
import { getInstruction, type Instruction } from "@/lib/form-coach/instruction";
import { summarizeSet, type SetObservation } from "@/lib/form-coach/result";

const instructionOf = (key: string) => getInstruction(key) as Instruction;

describe("set results", () => {
  const pushUp = instructionOf("home.wide_grip_pushups");
  const set = (units: SetObservation["units"], visibility = 0.95): SetObservation => ({
    units,
    seconds: 30,
    tempo: { effort: 1.2, return: 2.1 },
    visibility,
  });
  const clean = (count: number): SetObservation["units"] => Array.from({ length: count }, () => []);

  it("praises a clean set", () => {
    const result = summarizeSet(pushUp, set(clean(10)));
    expect(result).toMatchObject({ score: 100, issues: [], advice: "keep", reps: { counted: 10, clean: 10 } });
  });

  it("names one repeated mistake", () => {
    const result = summarizeSet(pushUp, set([...clean(6), ["hips_sag"], ["hips_sag"], ["hips_sag"], ["hips_sag"]]));
    expect(result.issues.map(({ id, reps }) => [id, reps])).toEqual([["hips_sag", 4]]);
    expect(result.reps).toEqual({ counted: 10, clean: 6 });
    expect(result.advice).toBe("fix_one_thing");
    expect(result.score).toBeLessThan(100);
  });

  it("does not report a single slip", () => {
    const result = summarizeSet(pushUp, set([...clean(9), ["hips_sag"]]));
    expect(result.issues).toEqual([]);
  });

  it("suggests less weight when most reps break down", () => {
    expect(summarizeSet(pushUp, set(Array.from({ length: 8 }, () => ["hips_sag"]))).advice).toBe("lighten");
  });

  it("gives no score when the camera saw too little", () => {
    for (const result of [summarizeSet(pushUp, set(clean(10), 0.4)), summarizeSet(pushUp, set(clean(2)))]) {
      expect(result).toMatchObject({ score: null, advice: "not_enough_data", issues: [] });
    }
  });

  it("ignores mistakes this exercise cannot show and never scores blocked machines", () => {
    const bench = instructionOf("gym.bench_press");
    const result = summarizeSet(bench, set(Array.from({ length: 8 }, () => ["elbows_flare"])));
    expect(result).toMatchObject({ score: null, issues: [], advice: "keep" });
    expect(result.notChecked).toContain("elbows_flare");
  });

  it("counts seconds, not reps, for holds", () => {
    const result = summarizeSet(instructionOf("home.wall_sit"), set(clean(30)));
    expect(result.reps).toEqual({ counted: 0, clean: 0 });
    expect(result.tempo).toBeNull();
    expect(result.score).toBe(100);
  });
});
