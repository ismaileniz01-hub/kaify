/**
 * Long-term coach memory: pure helpers (no database, no model calls).
 *
 * Cards are short, dated notes a background job writes after a chat session
 * (goal, dated event, life situation, win, struggle, promise, preference,
 * important moment, month summary). Each coach gets one stable block made of
 * the cards it may see plus weekly progress numbers. The block sits in the
 * prompt cache between the coach prompt and the chat history, so it changes
 * at most a few times a day and costs a tenth of fresh input to read.
 *
 * Safety facts (allergies, injuries...) are not cards: they live in
 * user_safety_facts and never expire.
 */

import { foldChatMessage } from "@/lib/i18n/fold-diacritics";

export const MEMORY_KINDS = [
  "goal",
  "event",
  "life",
  "win",
  "struggle",
  "promise",
  "preference",
  "moment",
  "month_summary",
] as const;
export type MemoryKind = (typeof MEMORY_KINDS)[number];

export const MEMORY_COACHES = ["alex", "maya", "leo", "kai"] as const;
export type MemoryCoach = (typeof MEMORY_COACHES)[number];
export type MemoryVisibility = "all" | MemoryCoach;

export function isMemoryCoach(coach: string): coach is MemoryCoach {
  return (MEMORY_COACHES as readonly string[]).includes(coach);
}

export type CoachMemory = {
  id: string;
  kind: MemoryKind;
  text: string;
  importance: 1 | 2 | 3;
  visibility: MemoryVisibility;
  eventDate: string | null;
  followedUpAt: string | null;
  createdAt: string;
  expiresAt: string;
};

export type ProgressSnapshot = {
  weekStart: string;
  daysLogged: number;
  weightAvgKg: number | null;
  caloriesAvg: number | null;
  proteinAvgG: number | null;
  workouts: number;
  stepsAvg: number | null;
  topLifts: Record<string, string>;
  leoOverall: number | null;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** Most cards in the stable block; the rest are reachable by keyword (4b). */
export const BLOCK_MAX_CARDS = 14;
const BLOCK_MAX_CHARS = 2200;
const CARD_MAX_CHARS = 160;
/** Weeks of progress shown in the block. */
const PROGRESS_WEEKS = 4;
/** After the event, how many days the coach may still ask how it went. */
const FOLLOW_UP_DAYS = 3;

function addDays(date: string, days: number): string {
  const d = new Date(`${date}T12:00:00.000Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * How long a card lives. Importance 1: 90 days, 2: 6 months, 3: 12 months.
 * A dated event lives at least 12 months after it was told (yearly recall)
 * and 30 days past its date. Month summaries: 24 months.
 */
export function memoryExpiry(
  kind: MemoryKind,
  importance: 1 | 2 | 3,
  now: Date,
  eventDate?: string | null,
): string {
  if (kind === "month_summary") return new Date(now.getTime() + 730 * DAY_MS).toISOString();
  const days = kind === "event" ? 365 : importance === 3 ? 365 : importance === 2 ? 183 : 90;
  let expires = now.getTime() + days * DAY_MS;
  if (eventDate) {
    const afterEvent = Date.parse(`${eventDate}T00:00:00.000Z`) + 30 * DAY_MS;
    if (Number.isFinite(afterEvent)) expires = Math.max(expires, afterEvent);
  }
  return new Date(expires).toISOString();
}

/** Cards this coach may see: shared ones and the ones told to it. */
export function memoriesForCoach(memories: CoachMemory[], coach: string): CoachMemory[] {
  return memories.filter((m) => m.visibility === "all" || m.visibility === coach);
}

/** Stable order: importance, then oldest first, then id. */
function stableOrder(a: CoachMemory, b: CoachMemory): number {
  return (
    b.importance - a.importance ||
    a.createdAt.localeCompare(b.createdAt) ||
    a.id.localeCompare(b.id)
  );
}

function clip(text: string, max = CARD_MAX_CHARS): string {
  const flat = text.replace(/[\r\n]+/g, " ").replace(/\s+/g, " ").trim();
  return flat.length <= max ? flat : `${flat.slice(0, max - 1).trim()}…`;
}

export function formatCard(m: CoachMemory): string {
  const told = m.createdAt.slice(0, 10);
  const event = m.eventDate ? ` (on ${m.eventDate})` : "";
  return `- [${told}] ${m.kind}${event}: ${clip(m.text)}`;
}

/** Cards in the block (cap) and the rest (archive, for keyword recall). */
export function splitBlockAndArchive(memories: CoachMemory[]): {
  block: CoachMemory[];
  archive: CoachMemory[];
} {
  const ordered = [...memories].sort(stableOrder);
  const block: CoachMemory[] = [];
  const archive: CoachMemory[] = [];
  let chars = 0;
  for (const m of ordered) {
    const line = formatCard(m);
    if (block.length < BLOCK_MAX_CARDS && chars + line.length <= BLOCK_MAX_CHARS) {
      block.push(m);
      chars += line.length + 1;
    } else {
      archive.push(m);
    }
  }
  return { block, archive };
}

export type DueEvents = { today: CoachMemory[]; askHowItWent: CoachMemory[] };

/** Events on `today`, and past events (1-3 days) nobody asked about yet. */
export function dueEvents(memories: CoachMemory[], today: string): DueEvents {
  const out: DueEvents = { today: [], askHowItWent: [] };
  const earliest = addDays(today, -FOLLOW_UP_DAYS);
  for (const m of memories) {
    if (m.kind !== "event" || !m.eventDate) continue;
    if (m.eventDate === today) out.today.push(m);
    else if (m.eventDate < today && m.eventDate >= earliest && !m.followedUpAt) {
      out.askHowItWent.push(m);
    }
  }
  out.today.sort(stableOrder);
  out.askHowItWent.sort(stableOrder);
  return out;
}

function round(n: number | null, digits = 0): string | null {
  if (n === null || !Number.isFinite(n)) return null;
  const f = 10 ** digits;
  return String(Math.round(n * f) / f);
}

/**
 * One line per week, oldest first. Under 18 the line has no body weight and
 * no Leo score (existing under-18 rules: no weigh-in or body numbers).
 */
export function formatProgressLines(
  snapshots: ProgressSnapshot[],
  options: { under18: boolean },
): string[] {
  const weeks = [...snapshots]
    .filter((s) => s.daysLogged > 0 || s.workouts > 0)
    .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
    .slice(-PROGRESS_WEEKS);
  return weeks.map((s) => {
    const parts: string[] = [];
    const weight = round(s.weightAvgKg, 1);
    if (weight && !options.under18) parts.push(`weight avg ${weight} kg`);
    const kcal = round(s.caloriesAvg);
    if (kcal) parts.push(`${kcal} kcal/day`);
    const protein = round(s.proteinAvgG);
    if (protein) parts.push(`protein ${protein} g/day`);
    parts.push(`${s.workouts} workouts`);
    const steps = round(s.stepsAvg);
    if (steps) parts.push(`${steps} steps/day`);
    const lifts = Object.entries(s.topLifts)
      .slice(0, 4)
      .map(([k, v]) => `${k} ${v}`);
    if (lifts.length) parts.push(`best sets ${lifts.join(", ")}`);
    if (s.leoOverall !== null && !options.under18) parts.push(`Leo score ${s.leoOverall}`);
    return `- week of ${s.weekStart} (${s.daysLogged} days logged): ${parts.join(", ")}`;
  });
}

const EVENT_RULES: Record<MemoryCoach, { today: string; after: string }> = {
  kai: {
    today: "wish them luck once, short and warm",
    after: "ask once how it went; if it went badly, listen first, no jokes",
  },
  alex: {
    today: "if they train today, offer a shorter, lighter session",
    after: "do not ask; Kai asks",
  },
  maya: { today: "only if food comes up: an easy meal for the day", after: "do not ask; Kai asks" },
  leo: { today: "do not bring it up", after: "do not ask; Kai asks" },
};

/**
 * The stable memory block for one coach. Byte-identical while the cards,
 * snapshots and date stay the same, so it is read from the prompt cache.
 * Returns "" when there is nothing to remember yet.
 */
export function buildMemoryBlock(input: {
  coach: MemoryCoach;
  today: string;
  memories: CoachMemory[];
  snapshots: ProgressSnapshot[];
  under18: boolean;
}): { block: string; archive: CoachMemory[]; askedFollowUps: string[] } {
  const visible = memoriesForCoach(input.memories, input.coach);
  const { block, archive } = splitBlockAndArchive(visible);
  const due = dueEvents(visible, input.today);
  const progress = formatProgressLines(input.snapshots, { under18: input.under18 });
  if (block.length === 0 && progress.length === 0 && due.today.length === 0 && due.askHowItWent.length === 0) {
    return { block: "", archive, askedFollowUps: [] };
  }

  const rules = EVENT_RULES[input.coach];
  const data: string[] = [`today: ${input.today}`];
  if (block.length) data.push("cards (date told, kind, note):", ...block.map(formatCard));
  if (due.today.length) {
    data.push(`events today (${rules.today}):`, ...due.today.map((m) => `- ${clip(m.text)}`));
  }
  if (due.askHowItWent.length) {
    data.push(
      `events just passed (${rules.after}):`,
      ...due.askHowItWent.map((m) => `- ${m.eventDate}: ${clip(m.text)}`),
    );
  }
  if (progress.length) data.push("weekly progress (app data, oldest first):", ...progress);

  const header = [
    "LONG_TERM_MEMORY: what this user told the team in earlier chats, and their weekly numbers.",
    "- Bring up at most one card per reply, only when it helps this moment; never recite the list or exact dates (say \"two weeks ago\", \"last month\").",
    "- Compare then and now only with the weekly progress numbers; never invent a number or a memory.",
    "- Every existing rule still applies (safety, under-18, eating-disorder signs, no body-fat numbers for minors).",
    "- Allergies, injuries and health limits are in USER_CONTEXT, not here; they always apply.",
  ].join("\n");

  return {
    block: `${header}\n${data.join("\n")}`,
    archive,
    askedFollowUps:
      input.coach === "kai" ? due.askHowItWent.map((m) => m.id) : [],
  };
}

function tokens(text: string): Set<string> {
  return new Set(
    foldChatMessage(text)
      .split(/[^\p{L}\p{N}]+/u)
      .filter((t) => t.length >= 4),
  );
}

/**
 * 4b: older cards that did not fit in the block, matched to the current
 * message by shared words. At most `limit`, best match first.
 */
export function recallArchive(archive: CoachMemory[], message: string, limit = 3): string[] {
  const words = tokens(message);
  if (words.size === 0) return [];
  return archive
    .map((m) => {
      let hits = 0;
      for (const t of tokens(m.text)) if (words.has(t)) hits += 1;
      return { m, hits };
    })
    .filter((r) => r.hits >= 1)
    .sort((a, b) => b.hits - a.hits || stableOrder(a.m, b.m))
    .slice(0, limit)
    .map((r) => `earlier note [${r.m.createdAt.slice(0, 10)}] ${r.m.kind}: ${clip(r.m.text)}`);
}
