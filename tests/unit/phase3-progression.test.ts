import { describe, expect, it } from "vitest";
import {
  clampLoadJump,
  isUnsafeLoadJump,
  nextPrescription,
  type SetPrescription,
} from "@/lib/training/progression";
import { isValidSwap, templateBySlug, WORKOUT_TEMPLATES } from "@/lib/training/templates";

const bench: SetPrescription = {
  exerciseKey: "library.ex.gym.bench_press",
  movement: "upper",
  targetSets: 3,
  targetReps: 8,
  loadKg: 50,
};

describe("F3 double-progression rules", () => {
  it("increments upper body load only when all sets hit the target", () => {
    const next = nextPrescription(bench, {
      status: "completed",
      logged: [
        { exerciseKey: bench.exerciseKey, reps: 8, loadKg: 50 },
        { exerciseKey: bench.exerciseKey, reps: 8, loadKg: 50 },
        { exerciseKey: bench.exerciseKey, reps: 8, loadKg: 50 },
      ],
    });
    expect(next.loadKg).toBe(52.5);
  });

  it("holds load when a set misses the target", () => {
    const next = nextPrescription(bench, {
      status: "completed",
      logged: [
        { exerciseKey: bench.exerciseKey, reps: 8, loadKg: 50 },
        { exerciseKey: bench.exerciseKey, reps: 6, loadKg: 50 },
        { exerciseKey: bench.exerciseKey, reps: 8, loadKg: 50 },
      ],
    });
    expect(next.loadKg).toBe(50);
  });

  it("clamps load jumps to 10 percent", () => {
    expect(clampLoadJump(100, 130)).toBe(110);
    expect(isUnsafeLoadJump(100, 115)).toBe(true);
    expect(isUnsafeLoadJump(100, 110)).toBe(false);
  });

  it("reduces volume after a missed session and load on deload", () => {
    expect(nextPrescription(bench, { status: "missed" }).targetSets).toBe(2);
    expect(nextPrescription(bench, { status: "deload" }).loadKg).toBe(30);
    expect(nextPrescription(bench, { status: "rest" })).toEqual(bench);
  });
});

describe("F3 reusable templates", () => {
  it("ships gym and home 3-day templates from the exercise catalog", () => {
    expect(WORKOUT_TEMPLATES.map((row) => row.slug)).toEqual(["gym-full-3", "home-full-3"]);
    expect(templateBySlug("gym-full-3")?.days).toHaveLength(3);
  });

  it("allows swaps only inside the same muscle group", () => {
    expect(isValidSwap("library.ex.gym.bench_press", "library.ex.gym.incline_bench_press")).toBe(
      true,
    );
    expect(isValidSwap("library.ex.gym.bench_press", "library.ex.gym.barbell_squat")).toBe(false);
  });
});

describe("K-029: progression follows what was logged", () => {
  const sets = (n: number, reps: number, loadKg: number) =>
    Array.from({ length: n }, () => ({ exerciseKey: bench.exerciseKey, reps, loadKg }));
  const starter = { ...bench, loadKg: 2.5 };

  it("progresses from the logged 60 kg, not the 2.5 kg default", () => {
    expect(nextPrescription(starter, { status: "completed", logged: sets(3, 8, 60) }).loadKg).toBe(62.5);
  });

  it("a missed target moves the plan to the load actually used", () => {
    expect(nextPrescription(starter, { status: "completed", logged: sets(3, 6, 60) }).loadKg).toBe(60);
  });

  it("empty load fields do not drop a loaded exercise to 0", () => {
    expect(nextPrescription(bench, { status: "completed", logged: sets(3, 8, 0) }).loadKg).toBe(52.5);
  });

  it("recovers from a deload as soon as full loads are logged", () => {
    const deloaded = nextPrescription(bench, { status: "deload" });
    expect(deloaded.loadKg).toBe(30);
    expect(nextPrescription(deloaded, { status: "completed", logged: sets(3, 8, 50) }).loadKg).toBe(52.5);
  });

  it("a fully hit session restores volume cut by a missed one", () => {
    const cut = nextPrescription(bench, { status: "missed" });
    expect(cut.targetSets).toBe(2);
    expect(nextPrescription(cut, { status: "completed", logged: sets(2, 8, 50), baseSets: 3 }).targetSets).toBe(3);
  });
});
