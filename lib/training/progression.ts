export type MovementClass = "upper" | "lower" | "core";
export type SessionStatus = "completed" | "missed" | "rest" | "deload";

export const UPPER_INCREMENT_KG = 2.5;
export const LOWER_INCREMENT_KG = 5;
export const CORE_INCREMENT_KG = 0;
export const MAX_LOAD_JUMP_RATIO = 0.1;
export const DELOAD_LOAD_RATIO = 0.6;
export const MISSED_VOLUME_RATIO = 0.8;

export type SetPrescription = {
  exerciseKey: string;
  movement: MovementClass;
  targetSets: number;
  targetReps: number;
  loadKg: number;
};

export type LoggedSet = {
  exerciseKey: string;
  reps: number;
  loadKg: number;
};

export function incrementForMovement(movement: MovementClass): number {
  if (movement === "upper") return UPPER_INCREMENT_KG;
  if (movement === "lower") return LOWER_INCREMENT_KG;
  return CORE_INCREMENT_KG;
}

export function clampLoadJump(previousKg: number, proposedKg: number): number {
  if (previousKg <= 0) return Math.max(0, proposedKg);
  const max = previousKg * (1 + MAX_LOAD_JUMP_RATIO);
  return roundLoad(Math.min(proposedKg, max));
}

export function isUnsafeLoadJump(previousKg: number, nextKg: number): boolean {
  if (previousKg <= 0) return false;
  return nextKg > previousKg * (1 + MAX_LOAD_JUMP_RATIO) + 0.01;
}

export function allSetsHitTarget(
  logged: LoggedSet[],
  prescription: SetPrescription,
): boolean {
  const rows = logged.filter((row) => row.exerciseKey === prescription.exerciseKey);
  if (rows.length < prescription.targetSets) return false;
  return rows
    .slice(0, prescription.targetSets)
    .every((row) => row.reps >= prescription.targetReps);
}

/**
 * K-029: the load the user actually worked with: the lightest of the counted
 * sets. Null when nothing was logged, or when every load is 0 for a loaded
 * exercise (the load field was left empty, not a bodyweight set).
 */
export function workingLoad(
  logged: LoggedSet[],
  current: SetPrescription,
): number | null {
  const rows = logged
    .filter((row) => row.exerciseKey === current.exerciseKey)
    .slice(0, Math.max(1, current.targetSets));
  if (rows.length === 0) return null;
  const loads = rows.map((row) => Math.max(0, row.loadKg));
  if (current.loadKg > 0 && loads.every((load) => load === 0)) return null;
  return Math.min(...loads);
}

export function nextPrescription(
  current: SetPrescription,
  input: {
    status: SessionStatus;
    logged?: LoggedSet[];
    /** Template volume to restore after a missed-session cut (K-029). */
    baseSets?: number;
  },
): SetPrescription {
  if (input.status === "rest") return { ...current };
  if (input.status === "deload") {
    return {
      ...current,
      loadKg: roundLoad(current.loadKg * DELOAD_LOAD_RATIO),
    };
  }
  if (input.status === "missed") {
    return {
      ...current,
      targetSets: Math.max(1, Math.round(current.targetSets * MISSED_VOLUME_RATIO)),
    };
  }

  const logged = input.logged ?? [];
  // K-029: progress from what was lifted, not from the stored prescription
  // (a user logging 60 kg was offered 2.5 kg steps from the 0-2.5 kg default).
  const base = workingLoad(logged, current) ?? current.loadKg;
  const hit = allSetsHitTarget(logged, current);
  if (!hit) return { ...current, loadKg: roundLoad(base) };
  const proposed = base + incrementForMovement(current.movement);
  return {
    ...current,
    // A fully hit session also restores volume cut by a missed session.
    targetSets: Math.max(current.targetSets, input.baseSets ?? current.targetSets),
    loadKg: roundLoad(clampLoadJump(base, proposed)),
  };
}

export function roundLoad(value: number): number {
  return Math.round(Math.max(0, value) * 4) / 4;
}
