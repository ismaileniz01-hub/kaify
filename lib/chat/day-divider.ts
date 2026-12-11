import type { LangCode } from "@/lib/lang-context-types";
import { formatDate, type LocaleTranslator } from "@/lib/i18n/format";

/** Local calendar day of a message; messages sent this session count as now. */
export function chatDayKey(iso: string | undefined, now = new Date()): string {
  const date = iso ? new Date(iso) : now;
  if (Number.isNaN(date.getTime())) return chatDayKey(undefined, now);
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

/** A divider goes above the first message and wherever the day changes. */
export function startsNewDay<T extends { at?: string }>(
  messages: readonly T[],
  index: number,
  now = new Date(),
): boolean {
  const current = messages[index];
  if (!current) return false;
  if (index === 0) return true;
  const previous = messages[index - 1];
  return chatDayKey(previous?.at, now) !== chatDayKey(current.at, now);
}

/** "Today", "Yesterday", else a short weekday and date. */
export function chatDayLabel(
  iso: string | undefined,
  lang: LangCode,
  t: LocaleTranslator,
  now = new Date(),
): string {
  const key = chatDayKey(iso, now);
  if (key === chatDayKey(undefined, now)) return t("home.today");
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (key === chatDayKey(yesterday.toISOString(), now)) return t("common.yesterday");
  const date = iso ? new Date(iso) : now;
  const sameYear = date.getFullYear() === now.getFullYear();
  return formatDate(date, lang, {
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(sameYear ? {} : { year: "numeric" }),
  });
}

/** Quick replies sit over the composer once the coach has answered. */
export function shouldOfferQuickReplies(
  messages: readonly { from: string; streaming?: boolean }[],
  state: { busy: boolean; draft: string; hasPhoto: boolean },
): boolean {
  if (state.busy || state.hasPhoto || state.draft.trim() !== "") return false;
  const last = messages[messages.length - 1];
  return Boolean(last && last.from === "coach" && !last.streaming);
}
