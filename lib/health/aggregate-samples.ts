export type StepSample = {
  startDate: string;
  value: number;
  /** Device or app that wrote the sample (iPhone, Watch, Samsung Health…). */
  sourceId?: string;
};

export const MAX_DAILY_STEPS = 100_000;

export type StepReadWindow = {
  startIso: string;
  endIso: string;
  startKey: string;
};

export type LocalDayWindow = {
  /** YYYY-MM-DD in the phone's time zone. */
  date: string;
  /** Local midnight, as an instant. */
  startIso: string;
  /** The next local midnight (exclusive). 23 or 25 hours later on a DST day. */
  endIso: string;
};

export function clampDaySteps(value: unknown): number {
  return Math.max(0, Math.min(MAX_DAILY_STEPS, Math.round(Number(value) || 0)));
}

export function localDateKeyFromIso(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date(iso));
  } catch {
    return iso.slice(0, 10);
  }
}

/** Minutes that `timeZone` is ahead of UTC at instant `ms`. */
export function zoneOffsetMinutes(ms: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(ms));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const asUtc = Date.UTC(
    get("year"),
    get("month") - 1,
    get("day"),
    get("hour") % 24,
    get("minute"),
    get("second"),
  );
  const wholeSeconds = Math.floor(ms / 1000) * 1000;
  return Math.round((asUtc - wholeSeconds) / 60_000);
}

export function addDaysToDateKey(key: string, days: number): string {
  const [y, m, d] = key.split("-").map(Number);
  const t = Date.UTC(y!, m! - 1, d! + days);
  return new Date(t).toISOString().slice(0, 10);
}

/**
 * The first instant of local day `dateKey` in `timeZone`. Uses the offset in
 * force at that midnight, so DST days come out as 23 or 25 hours. Where a zone
 * skips midnight itself (a few zones change at 00:00), it returns 01:00.
 */
export function zonedMidnightMs(dateKey: string, timeZone: string): number {
  const [y, m, d] = dateKey.split("-").map(Number);
  const wallUtc = Date.UTC(y!, m! - 1, d!);
  let t = wallUtc - zoneOffsetMinutes(wallUtc, timeZone) * 60_000;
  const corrected = wallUtc - zoneOffsetMinutes(t, timeZone) * 60_000;
  if (corrected !== t) t = corrected;
  // Midnight did not exist that day: step forward to the first local instant.
  for (
    let i = 0;
    i < 4 && localDateKeyFromIso(new Date(t).toISOString(), timeZone) < dateKey;
    i++
  ) {
    t += 60 * 60_000;
  }
  return t;
}

/** The last `days` local calendar days, oldest first, today last. */
export function localDayWindows(now: Date, timeZone: string, days = 7): LocalDayWindow[] {
  const todayKey = localDateKeyFromIso(now.toISOString(), timeZone);
  const out: LocalDayWindow[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = addDaysToDateKey(todayKey, -i);
    out.push({
      date,
      startIso: new Date(zonedMidnightMs(date, timeZone)).toISOString(),
      endIso: new Date(zonedMidnightMs(addDaysToDateKey(date, 1), timeZone)).toISOString(),
    });
  }
  return out;
}

/** Whole last-7-local-days range (start of the oldest day to the next midnight). */
export function stepReadWindow(now: Date, timeZone: string): StepReadWindow {
  const windows = localDayWindows(now, timeZone, 7);
  return {
    startIso: windows[0]!.startIso,
    endIso: windows[windows.length - 1]!.endIso,
    startKey: windows[0]!.date,
  };
}

/** Sum samples onto local calendar days. Use only on samples from ONE source. */
export function aggregateStepSamples(
  samples: StepSample[],
  timeZone: string,
): Array<{ date: string; steps: number }> {
  const byDate = new Map<string, number>();
  for (const sample of samples) {
    if (!sample?.startDate) continue;
    const date = localDateKeyFromIso(sample.startDate, timeZone);
    const steps = clampDaySteps(sample.value);
    byDate.set(date, Math.min(MAX_DAILY_STEPS, (byDate.get(date) ?? 0) + steps));
  }
  return [...byDate.entries()]
    .map(([date, steps]) => ({ date, steps }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Raw-sample fallback without double counting: an iPhone and a Watch both
 * record the same walk, so their samples must never be added together. Each
 * source is summed on its own and the day keeps the largest source. Samples
 * that name no source cannot be told apart, so they are not used.
 */
export function largestSourcePerDay(
  samples: StepSample[],
  timeZone: string,
): Array<{ date: string; steps: number }> {
  const bySource = new Map<string, StepSample[]>();
  for (const sample of samples) {
    const source = sample?.sourceId?.trim();
    if (!source || !sample.startDate) continue;
    const list = bySource.get(source) ?? [];
    list.push(sample);
    bySource.set(source, list);
  }
  const best = new Map<string, number>();
  for (const list of bySource.values()) {
    for (const row of aggregateStepSamples(list, timeZone)) {
      if (row.steps > (best.get(row.date) ?? 0)) best.set(row.date, row.steps);
    }
  }
  return [...best.entries()]
    .map(([date, steps]) => ({ date, steps }))
    .sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Steps in one local day from the platform's de-duplicated statistics
 * (HealthKit statistics, Health Connect aggregate). A 25-hour DST day can come
 * back as two buckets, which are added. `null` means nothing usable came back.
 */
export function aggregatedBucketSteps(
  samples: Array<{ value?: number; values?: { sum?: number } }> | undefined,
): number | null {
  if (!samples) return null;
  if (samples.length === 0) return 0;
  let total = 0;
  let seen = false;
  for (const sample of samples) {
    const primary = Number(sample.value);
    const sum = Number(sample.values?.sum);
    // Some plugin builds put 0 in `value` and the real total in `values.sum`.
    const value =
      Number.isFinite(primary) && primary > 0 ? primary : Number.isFinite(sum) ? sum : primary;
    if (!Number.isFinite(value)) continue;
    seen = true;
    total += value;
  }
  return seen ? clampDaySteps(total) : null;
}
