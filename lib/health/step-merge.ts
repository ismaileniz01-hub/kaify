/** google_fit: Android rows saved before Health Connect got its own label. */
export const STEP_SOURCES = ["healthkit", "google_fit", "health_connect", "manual"] as const;

export type StepSource = (typeof STEP_SOURCES)[number];

/**
 * One value per day across sources: the highest. Sources are never added
 * together, so an old phone, a second device or a manual entry cannot double a
 * day, and a stale device with fewer steps cannot lower it.
 */
export function maxStepsByDate(
  rows: ReadonlyArray<{ entry_date: string; steps: number | string | null }>,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const row of rows) {
    const steps = Math.max(0, Math.round(Number(row.steps) || 0));
    const prev = out.get(row.entry_date);
    if (prev === undefined || steps > prev) out.set(row.entry_date, steps);
  }
  return out;
}
