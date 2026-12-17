import { SESSION_RULES } from "./instruction";
import { SIGNALS } from "./signals";
import type { Detection, Limit } from "./types";

export type BySignal = Extract<Detection, { by: "signal" }>;

export const isOutside = (limit: Limit, value: number): boolean => {
  if ("below" in limit) return value < limit.below;
  if ("above" in limit) return value > limit.above;
  return value < limit.outside[0] || value > limit.outside[1];
};

/** How far beyond the limit a mistake is called a big one: degrees for angles, otherwise shares of the body. */
const FAR_DEGREES = 14;
const FAR_SHARE = 0.16;

/** The same check for a mistake nobody should make: clearly further off than the limit. */
export function farther(detect: BySignal): BySignal {
  const { limit } = detect;
  const isDegrees = ["angle", "tilt", "swing"].includes(SIGNALS[detect.signal].kind);
  const by = isDegrees ? FAR_DEGREES : FAR_SHARE;
  if ("below" in limit) return { ...detect, limit: { below: limit.below - by } };
  if ("above" in limit) return { ...detect, limit: { above: limit.above + by } };
  return { ...detect, limit: { outside: [limit.outside[0] - by, limit.outside[1] + by] } };
}

/** Turns one measurement over time into values that can be compared with a limit. */
function trace(measureAs: BySignal["measure"], values: number[]): number[] {
  if (measureAs === "min" || measureAs === "max") return values;
  let low = Infinity;
  let high = -Infinity;
  return values.map((value) => {
    low = Math.min(low, value);
    high = Math.max(high, value);
    if (measureAs === "rise") return value - low;
    if (measureAs === "fall") return high - value;
    return high - low;
  });
}

/** Limits such as "the knee must reach 80" are only known to be missed when the rep is over. */
const isKnownAtEnd = ({ measure: by, limit }: BySignal): boolean =>
  (by === "range" && "below" in limit) || (by === "max" && "below" in limit) || (by === "min" && "above" in limit);

/** "Between 1 and 2.6 at its largest": too large is known at once, too small only at the end. */
const whileMoving = ({ measure: by, limit }: BySignal): Limit =>
  by === "max" && "outside" in limit ? { above: limit.outside[1] } : limit;

/** True when the limit is broken right now. */
export function isBrokenNow(detect: BySignal, values: number[]): boolean {
  const limit = whileMoving(detect);
  const value = values.at(-1);
  if (value === undefined || isKnownAtEnd(detect)) return false;
  if (!isOutside(limit, trace(detect.measure, values).at(-1) ?? value)) return false;
  // Swinging back to where the rep began is the correction, not the mistake.
  return detect.measure !== "range" || !("above" in limit) || Math.abs(value - values[0]) > limit.above / 2;
}

/** True when the limit is broken without interruption for long enough to be more than noise. */
export function isBroken(
  detect: BySignal,
  points: Array<{ t: number; value: number }>,
): boolean {
  if (detect.measure === "max" && "outside" in detect.limit) {
    const least = detect.limit.outside[0];
    if (points.every((p) => p.value < least)) return true;
  }
  const limit = whileMoving(detect);
  // "Never got far enough" is only known at the end: the whole stretch has to stay below.
  if (detect.measure === "range" && "below" in limit) {
    return isOutside(limit, trace("range", points.map((p) => p.value)).at(-1) ?? 0);
  }
  if (isKnownAtEnd(detect)) {
    return points.every((p) => isOutside(limit, p.value));
  }
  const traced = trace(detect.measure, points.map((p) => p.value));
  let since: number | null = null;
  return traced.some((value, i) => {
    if (!isOutside(limit, value)) since = null;
    else since ??= points[i].t;
    return since !== null && points[i].t - since >= SESSION_RULES.minIssueMs;
  });
}
