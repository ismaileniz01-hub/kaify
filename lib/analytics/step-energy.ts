/**
 * Calories burned by walking, estimated from the step count and body weight:
 * about half a calorie per kilogram for every thousand steps (some 35 kcal
 * per 1,000 steps at 70 kg). Without a weight, 70 kg is assumed.
 */
const KCAL_PER_KG_PER_STEP = 0.0005;
const DEFAULT_WEIGHT_KG = 70;

export function stepCalories(steps: number | null | undefined, weightKg: number | null | undefined): number {
  const count = Number(steps);
  if (!Number.isFinite(count) || count <= 0) return 0;
  const weight = Number(weightKg);
  const kg = Number.isFinite(weight) && weight > 0 ? weight : DEFAULT_WEIGHT_KG;
  return Math.round(count * kg * KCAL_PER_KG_PER_STEP);
}

/**
 * A day's intake with its walking taken off: what is eaten minus what the
 * steps burned, never below zero.
 */
export function netOfSteps(consumed: number, stepKcal: number): number {
  return Math.max(0, consumed - Math.max(0, stepKcal));
}
