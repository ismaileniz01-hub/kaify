/**
 * Seven chart slots for the analytics week chart. The API returns the
 * calendar week so far (Monday → today, 1–7 days); the chart always shows
 * seven columns, so the days still to come are padded as empty slots.
 */
export type WeekDayInput = {
  date: string;
  caloriesConsumed: number;
  caloriesBurned: number;
  calorieGoal: number;
  foodLogged: boolean;
  workoutsCompleted: number;
};

export type WeekSlot = {
  date: string;
  /** False for days that have not happened yet. */
  past: boolean;
  consumed: number;
  burned: number;
  goal: number;
  logged: boolean;
  workouts: number;
};

const SLOTS = 7;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function positive(value: unknown): number {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function buildWeekSlots(history: readonly WeekDayInput[] | null | undefined): WeekSlot[] {
  const days = (history ?? []).slice(-SLOTS);
  if (days.length === 0) return [];
  const slots: WeekSlot[] = days.map((day) => ({
    date: day.date,
    past: true,
    consumed: positive(day.caloriesConsumed),
    burned: positive(day.caloriesBurned),
    goal: positive(day.calorieGoal),
    logged: day.foodLogged ?? positive(day.caloriesConsumed) > 0,
    workouts: positive(day.workoutsCompleted),
  }));
  const last = days[days.length - 1];
  for (let i = 1; slots.length < SLOTS; i += 1) {
    slots.push({
      date: addDays(last.date, i),
      past: false,
      consumed: 0,
      burned: 0,
      goal: positive(last.calorieGoal),
      logged: false,
      workouts: 0,
    });
  }
  return slots;
}

/** A rounded ceiling for the y axis with a little headroom above the tallest mark. */
export function chartCeiling(values: readonly number[]): number {
  const max = Math.max(0, ...values.filter((v) => Number.isFinite(v)));
  if (max <= 0) return 1;
  const padded = max * 1.12;
  const magnitude = 10 ** Math.floor(Math.log10(padded));
  const step = magnitude / 2;
  return Math.ceil(padded / step) * step;
}

/** Index of the slot under a pointer at `x` within a chart `width` px wide. */
export function slotAt(x: number, width: number, count: number, rtl = false): number {
  if (count <= 0 || width <= 0) return 0;
  const ratio = Math.min(0.9999, Math.max(0, x / width));
  const index = Math.floor(ratio * count);
  return rtl ? count - 1 - index : index;
}

/** The last day that has happened: the chart opens on it. */
export function lastPastIndex(slots: readonly WeekSlot[]): number {
  for (let i = slots.length - 1; i >= 0; i -= 1) if (slots[i].past) return i;
  return 0;
}
