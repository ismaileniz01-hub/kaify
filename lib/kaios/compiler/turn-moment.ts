/**
 * What a friend knows without being told: what time it is for them, how long
 * ago you last talked, and which lines you have already used on them. All of
 * it changes from turn to turn, so it goes next to the user's message and
 * never into the cached prefix.
 */
import type { ChatTurn } from "@/lib/ai/types";
import type { RuntimeContext } from "@/lib/kaios/context/types";
import { foldChatMessage } from "@/lib/i18n/fold-diacritics";

export type TurnClock = {
  now: Date;
  /** IANA zone from the profile. "UTC" means the device never told us. */
  timezone: string;
  /** Newest earlier message in this thread, from either side (ISO). */
  lastMessageAt?: string | null;
};

const HOUR_MS = 3_600_000;

function localParts(at: Date, timezone: string): { day: string; weekday: string; hour: number; minute: string } | null {
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
      hour: "2-digit", minute: "2-digit", hourCycle: "h23", weekday: "long",
    }).formatToParts(at);
    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
    return { day: `${get("year")}-${get("month")}-${get("day")}`, weekday: get("weekday"), hour: Number(get("hour")), minute: get("minute") };
  } catch {
    return null;
  }
}

function partOfDay(hour: number): string {
  if (hour < 5) return "middle of the night";
  if (hour < 11) return "morning";
  if (hour < 14) return "midday";
  if (hour < 18) return "afternoon";
  if (hour < 22) return "evening";
  return "late evening";
}

/** Their local time, only when the device has told us a real zone. */
export function nowLine(clock: TurnClock): string | null {
  if (!clock.timezone || clock.timezone === "UTC") return null;
  const local = localParts(clock.now, clock.timezone);
  if (!local) return null;
  const late = local.hour >= 23 || local.hour < 5 ? "; no hard training or big meal now, sleep comes first" : "";
  return `  now: ${local.weekday} ${String(local.hour).padStart(2, "0")}:${local.minute}, ${partOfDay(local.hour)} where they are — use it only when it matters (greeting, today or tomorrow, a meal or session that fits the hour); never recite the clock${late}`;
}

/** First message after a day or more: the coach has to place old plans in time. */
export function isReturnAfterDays(clock: TurnClock | undefined): boolean {
  const last = clock?.lastMessageAt ? Date.parse(clock.lastMessageAt) : NaN;
  return Number.isFinite(last) && clock!.now.getTime() - last >= 20 * HOUR_MS;
}

function plusDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * 24 * HOUR_MS).toISOString().slice(0, 10);
}

/** What "today" and "tomorrow" meant in the chat before this one. */
function overNote(last: Date, today: string, timezone: string): string {
  const then = (localParts(last, timezone) ?? localParts(last, "UTC")!).day;
  if (then === today) return "";
  const tomorrow = plusDays(then, 1);
  return `; in the older messages above "today" was ${then} and "tomorrow" was ${tomorrow}${tomorrow < today ? ", both already over" : ", which is today"}`;
}

/** How long since the last message, in calendar days for them. */
export function gapLine(clock: TurnClock): string | null {
  const last = clock.lastMessageAt ? new Date(clock.lastMessageAt) : null;
  if (!last || !Number.isFinite(last.getTime())) return null;
  const elapsed = clock.now.getTime() - last.getTime();
  if (elapsed < 4 * HOUR_MS) return null;
  const today = localParts(clock.now, clock.timezone) ?? localParts(clock.now, "UTC")!;
  const then = localParts(last, clock.timezone) ?? localParts(last, "UTC")!;
  const days = Math.round((Date.parse(today.day) - Date.parse(then.day)) / (24 * HOUR_MS));
  if (days <= 0) return "  gap: you last talked earlier today; this is a new chat, words like \"now\" in the history are hours old";
  const ago = days === 1 ? "yesterday" : `${days} days ago`;
  const followUp = "If they were waiting for something back then (an interview, an exam, a match, a first try) and that day has passed, ask how it went now, before anything else";
  const over = overNote(last, today.day, clock.timezone);
  if (days < 7) return `  gap: you last talked ${ago}${over}. ${followUp}`;
  return `  gap: you last talked over a week ago (${days} days; do not say the number)${over}. ${followUp}. Otherwise be glad they are back in a few words — no guilt, no "where have you been", no count of days`;
}

/**
 * History with a short date note where a new sitting starts, so "tomorrow" in
 * an old message is read from its own day. The note depends only on the
 * messages themselves, so the cached history stays byte-identical.
 */
export function markSittings(turns: ChatTurn[], timezone = "UTC"): ChatTurn[] {
  let previous: number | null = null;
  return turns.map((turn) => {
    const sent = turn.at ? Date.parse(turn.at) : NaN;
    if (!Number.isFinite(sent)) return turn;
    const before = previous;
    previous = sent;
    if (turn.role !== "user" || (before !== null && sent - before < 4 * HOUR_MS)) return turn;
    const local = localParts(new Date(sent), timezone) ?? localParts(new Date(sent), "UTC")!;
    const over = before === null ? "" : overNote(new Date(before), local.day, timezone);
    return { ...turn, content: `[sent ${local.weekday} ${local.day}, ${partOfDay(local.hour)}${over}] ${turn.content}` };
  });
}

function wordsOf(text: string): string[] {
  return text.split(/\s+/).map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean);
}

const RECENT_REPLIES = 6;

/**
 * Openings of the last replies, and phrases already used in two or more of
 * them, so a coach does not greet or joke the same way again.
 */
export function wornLines(turns: ChatTurn[] | undefined): { openings: string[]; phrases: string[] } {
  const replies = (turns ?? []).filter((t) => t.role === "assistant").slice(-RECENT_REPLIES).map((t) => wordsOf(t.content));
  const openings: string[] = [];
  for (const words of replies.slice(-4)) {
    const opening = words.slice(0, 3).join(" ").slice(0, 40);
    if (opening && !openings.includes(opening)) openings.push(opening);
  }
  const seen = new Map<string, { shown: string; replies: Set<number> }>();
  replies.forEach((words, index) => {
    for (let i = 0; i + 3 <= words.length; i += 1) {
      const shown = words.slice(i, i + 3).join(" ");
      if (shown.length < 9 || shown.length > 48) continue;
      const key = foldChatMessage(shown);
      const entry = seen.get(key) ?? { shown, replies: new Set<number>() };
      entry.replies.add(index);
      seen.set(key, entry);
    }
  });
  const phrases = [...seen.values()]
    .filter((e) => e.replies.size >= 2)
    .sort((a, b) => b.replies.size - a.replies.size)
    .slice(0, 3)
    .map((e) => e.shown);
  return { openings, phrases };
}

const EMOJI_RE = /\p{Extended_Pictographic}/u;
const BUDDY_RE = /(?<!\p{L})(kanka|kank|buddy|bro|reis|kral|hocam)(?!\p{L})/iu;
const QUESTION_END_RE = /[?\u061f\uff1f][\s\p{Extended_Pictographic}\ufe0f)]*$/u;

/** Habits that give a machine away when they come in every single message. */
function habitLines(turns: ChatTurn[] | undefined): string[] {
  const replies = (turns ?? []).filter((t) => t.role === "assistant").slice(-2).map((t) => t.content.trim());
  if (replies.length === 0) return [];
  const out: string[] = [];
  if (QUESTION_END_RE.test(replies.at(-1)!)) out.push("your last message ended with a question, so this one ends on a statement");
  if (replies.length === 2 && replies.every((r) => EMOJI_RE.test(r))) out.push("no emoji this time");
  const buddy = replies.length === 2 && replies.every((r) => BUDDY_RE.test(r)) ? replies[1]!.match(BUDDY_RE)?.[1] : null;
  if (buddy) out.push(`leave out "${buddy.toLowerCase()}" this time`);
  return out;
}

function freshLine(turns: ChatTurn[] | undefined): string | null {
  const { openings, phrases } = wornLines(turns);
  const habits = habitLines(turns);
  if (openings.length < 2 && phrases.length === 0 && habits.length === 0) return null;
  const quote = (list: string[]) => list.map((s) => `"${s.replace(/"/g, "")}"`).join(", ");
  const parts: string[] = [];
  if (openings.length) parts.push(`your last replies opened with ${quote(openings)} — open differently`);
  if (phrases.length) parts.push(`already used: ${quote(phrases)} — say it another way`);
  parts.push(...habits, "no joke or image you already used in this chat; sound like the voice line above, not like a flat earlier reply");
  return `  fresh: ${parts.join("; ")}`;
}

/** Two short messages in a row, now and then: a reaction, then the point. */
export function wantsTwoBubbles(ctx: RuntimeContext): boolean {
  if (ctx.coach === "leo" || ctx.coach === "council" || ctx.outputSchemaName) return false;
  const words = wordsOf(ctx.userMessage).length;
  if (words < 4 || words > 40) return false;
  const lastReplies = (ctx.conversationTurns ?? []).filter((t) => t.role === "assistant").slice(-2);
  return lastReplies.length > 0 && lastReplies.every((t) => !/\n\s*\n/.test(t.content));
}

const RECALL_RE =
  /hat[ıi]rl[ıi]yor|unuttun|demi[sş]tim|s[oö]ylemi[sş]tim|en son ne|\b(remember|did i (?:say|tell)|i told you|last time)\b|erinnerst|recuerdas|te acuerdas|tu te souviens|ti ricordi|lembra/i;

export function buildTurnMoment(ctx: RuntimeContext): string[] {
  const lines = [
    RECALL_RE.test(ctx.userMessage) && ctx.conversationTurns?.length
      ? "  recall: they ask what you remember — find it in the history above or in LONG_TERM_MEMORY and say it plainly; \"I don't have it\" only when it is really not there"
      : null,
    ctx.clock ? nowLine(ctx.clock) : null,
    ctx.clock ? gapLine(ctx.clock) : null,
    freshLine(ctx.recentTurns ?? ctx.conversationTurns),
    wantsTwoBubbles(ctx)
      ? "  bubbles: if it feels natural, text this as two messages: a reaction of 2-8 words, a blank line, then the rest; same total length. Not when they are hurting"
      : null,
  ];
  return lines.filter((line): line is string => line !== null);
}
