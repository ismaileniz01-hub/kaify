import type { StepsPoint } from "@/lib/analytics/steps-chart";

/**
 * Illustrative step history for the marketing preview of the real
 * WeeklyChart: 12 weeks so the W / M / 3M toggles all work. Deterministic
 * (no Date.now) so server and client render the same labels.
 */
const WEEK_SHAPE = [0.82, 1.06, 0.94, 1.12, 0.9, 1.24, 0.92];
const ANCHOR = Date.UTC(2026, 8, 7); // a Monday

export const SAMPLE_STEPS: StepsPoint[] = Array.from({ length: 84 }, (_, i) => {
  const week = Math.floor(i / 7);
  const base = 5200 + week * 70;
  const steps = Math.round(base * WEEK_SHAPE[i % 7] + ((i * 37) % 300));
  const date = new Date(ANCHOR + i * 86_400_000).toISOString().slice(0, 10);
  return { date, steps };
});
