import { modelPath, type PoseReader } from "./pose";

/**
 * - fast: this device was measured and can run the largest model, so it is offered
 * - exact: the person turned it on
 * - slow: it was tried and was too slow, so it is not offered again
 */
export type ModelChoice = "fast" | "exact" | "slow";

const KEY = "kaify-form-model";
/** The largest model needs up to twice the time of the normal one. */
const FAST_MS = 35;
/** About 11 pictures per second; speed cannot be judged much below that. */
const SLOW_MS = 90;

export function readModelChoice(): ModelChoice | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === "fast" || value === "exact" || value === "slow" ? value : null;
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
export function learnFrom(reader: Pick<PoseReader, "size" | "pace">, choice: ModelChoice | null): ModelChoice | null {
  const pace = reader.pace();
  if (pace === null) return choice;
  if (reader.size === "heavy") return pace > SLOW_MS ? "slow" : choice;
  return choice === null && reader.size === "full" && pace <= FAST_MS ? "fast" : choice;
}
