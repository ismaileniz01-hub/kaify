import { modelPath, type ModelSize, type ModelWish } from "./pose";

/**
 * - fast: this device was measured and can run the largest model, so it is offered
 * - exact: the person turned it on
 * - slow: it was tried and was too slow, so it is not offered again
 * - light: even the normal model is too slow here, so the smallest one is used
 */
export type ModelChoice = "fast" | "exact" | "slow" | "light";

const KEY = "kaify-form-model";
/** The largest model needs up to twice the time of the normal one. */
const FAST_MS = 35;
/** About 11 pictures per second; speed cannot be judged much below that. */
const SLOW_MS = 90;

export const isTooSlow = (size: ModelSize, pace: number | null) => size !== "lite" && pace !== null && pace > SLOW_MS;
export const wishOf = (choice: ModelChoice | null): ModelWish => (choice === "exact" || choice === "light" ? choice : null);

export function readModelChoice(): ModelChoice | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "fast" || value === "exact" || value === "slow" || value === "light" ? value : null;
  } catch {
    return null;
  }
}

export function saveModelChoice(choice: ModelChoice) {
  // Fetched now, so the next set does not wait for it. The browser keeps the file.
  if (choice === "exact") void fetch(modelPath("heavy")).catch(() => undefined);
  try {
    window.localStorage.setItem(KEY, choice);
  } catch {
    // Private mode: the choice lasts until the page is closed.
  }
}

/** What the last set taught about this device. Returns the choice that holds from now on. */
export function learnFrom(size: ModelSize, pace: number | null, choice: ModelChoice | null): ModelChoice | null {
  if (pace === null) return choice;
  if (isTooSlow(size, pace)) return size === "heavy" ? "slow" : "light";
  return choice === null && size === "full" && pace <= FAST_MS ? "fast" : choice;
}
