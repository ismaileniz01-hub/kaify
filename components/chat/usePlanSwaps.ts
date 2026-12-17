"use client";

import { useEffect, useMemo, useState } from "react";
import { useLang } from "@/lib/lang-context";
import type { Swaps } from "@/lib/training/plan-to-run";
import type { RunExercise } from "@/lib/training/workout-run";
import type { WorkoutPlanCardDay } from "./WorkoutPlanCard";

type Planner = typeof import("@/lib/training/plan-to-run");

const KEY = "kaify-workout-swaps";
const LIMIT = 30;

const readAll = (): Record<string, Swaps> => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Swaps>;
  } catch {
    return {};
  }
};

/** The days of a plan as exercises the form check knows, with what the user swapped. Swaps stay on this device. */
export function usePlanSwaps(days: WorkoutPlanCardDay[], planKey = "shown") {
  const { t } = useLang();
  const [planner, setPlanner] = useState<Planner | null>(null);
  const [swaps, setSwaps] = useState<Swaps>({});
  useEffect(() => {
    let isOpen = true;
    void import("@/lib/training/plan-to-run").then((module) => {
      if (isOpen) setPlanner(module);
    });
    setSwaps(readAll()[planKey] ?? {});
    return () => {
      isOpen = false;
    };
  }, [planKey]);

  const lines = JSON.stringify(days.map(({ exercises }) => exercises.map(({ name, sets, reps }) => ({ name, sets, reps }))));
  const exercises = useMemo<RunExercise[][]>(
    () =>
      planner
        ? (JSON.parse(lines) as Parameters<Planner["planToRun"]>[0][]).map((day, di) =>
            planner.planToRun(day, (ei) => `${di}-${ei}`, (key) => t(key as "library.ex.gym.bench_press"), swaps),
          )
        : [],
    [lines, planner, swaps, t],
  );
  const sourceOf = (day: number) => `chat:${planKey}:${day}`;

  const save = (next: Swaps) => {
    if (JSON.stringify(next) === JSON.stringify(swaps)) return;
    setSwaps(next);
    const all = readAll();
    delete all[planKey];
    const kept = Object.entries(all).slice(-LIMIT + 1);
    try {
      localStorage.setItem(KEY, JSON.stringify(Object.fromEntries([...kept, [planKey, next]])));
    } catch {
      // Not saved; the swap lasts for this visit.
    }
  };
  return {
    exercises,
    sourceOf,
    swap: (day: number, index: number) => {
      const exercise = exercises[day]?.[index];
      const key = exercise && planner?.swapPlanned(sourceOf(day), exercise);
      if (exercise && key) save({ ...swaps, [exercise.id]: key });
    },
    /** Takes over what was swapped inside the workout. */
    keep: (day: number, run: RunExercise[]) => {
      if (!planner) return;
      const others = Object.fromEntries(Object.entries(swaps).filter(([id]) => !id.startsWith(`${day}-`)));
      save({ ...others, ...planner.swapsOf(run) });
    },
  };
}
