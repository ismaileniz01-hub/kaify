"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useUsage } from "@/components/usage/use-usage";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { formatDate, formatNumber, singleStop } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import type { UsageNodeDTO, UsageStatusDTO } from "@/lib/types/domain.types";

/** One coach message costs this much of the allowance (CHAT_MESSAGE_COST on the server). */
const MESSAGE_RESERVE = 1;
const DISMISSED_KEY = "kaify.usage.near";
const DAY = { day: "numeric", month: "long" } as const;

type Period = "week" | "month";

export type ChatLimit =
  | { kind: "full"; period: Period; resetsAt: string }
  | { kind: "near"; period: Period; percent: number; resetsAt: string; id: string }
  | { kind: "pace"; id: string };

/** What chat should say about the allowance, if anything. */
export function chatLimitOf(
  usage: UsageStatusDTO | null,
  dismissed: readonly string[],
  now = Date.now(),
): ChatLimit | null {
  if (!usage?.tier) return null;
  const { textWeek: week, textDay: day } = usage;
  const nodes: [Period, UsageNodeDTO][] = [["month", usage.textTokens]];
  if (week) nodes.push(["week", week]);

  // With both used up, the one that renews last is what they wait for.
  const full = nodes
    .filter(([, node]) => node.remaining < MESSAGE_RESERVE && Date.parse(node.resetsAt) > now)
    .sort(([, a], [, b]) => Date.parse(b.resetsAt) - Date.parse(a.resetsAt))[0];
  if (full) return { kind: "full", period: full[0], resetsAt: full[1].resetsAt };

  for (const [period, node] of nodes) {
    if (node.percent < 80 || Date.parse(node.resetsAt) <= now) continue;
    // Said once at 80% and once more at 95%, per period.
    const id = `${period}:${node.resetsAt.slice(0, 10)}:${node.percent >= 95 ? 95 : 80}`;
    if (dismissed.includes(id)) continue;
    return { kind: "near", period, percent: Math.min(99, Math.floor(node.percent)), resetsAt: node.resetsAt, id };
  }

  // Past today's even share: said once a day, and chat stays open. Not once
  // the week is nearly used up, because the note above has said it already.
  if (day && week && week.percent < 80 && day.used > day.limit && Date.parse(day.resetsAt) > now) {
    const id = `day:${day.resetsAt.slice(0, 10)}`;
    if (!dismissed.includes(id)) return { kind: "pace", id };
  }
  return null;
}

function readDismissed(): string[] {
  try {
    return (localStorage.getItem(DISMISSED_KEY) ?? "").split(",").filter(Boolean);
  } catch {
    return [];
  }
}

/** Allowance state for one open chat. */
export function useChatLimit() {
  const { usage, refresh } = useUsage();
  const [dismissed, setDismissed] = useState<string[]>([]);
  const [, wake] = useState(0);
  useEffect(() => setDismissed(readDismissed()), []);

  const limit = chatLimitOf(usage, dismissed);

  // Open the composer again by itself when the allowance starts over.
  const resetsAt = limit?.kind === "full" ? limit.resetsAt : null;
  useEffect(() => {
    if (!resetsAt) return;
    const wait = Math.min(Math.max(Date.parse(resetsAt) - Date.now(), 0) + 1_000, 2 ** 31 - 1);
    const timer = window.setTimeout(() => {
      wake((n) => n + 1);
      void refresh();
    }, wait);
    return () => window.clearTimeout(timer);
  }, [refresh, resetsAt]);

  const dismiss = useCallback((id: string) => {
    const next = [...readDismissed(), id].slice(-8);
    setDismissed(next);
    try {
      localStorage.setItem(DISMISSED_KEY, next.join(","));
    } catch {
      // Private mode: it stays hidden for this visit.
    }
  }, []);

  return { limit, refresh, dismiss, topPlan: usage?.tier === "premium_max" };
}

/** A calm note above the composer, or in its place when the allowance is used up. */
export function ChatLimitNotice({
  limit,
  topPlan,
  onDismiss,
}: {
  limit: ChatLimit;
  topPlan: boolean;
  onDismiss: (id: string) => void;
}) {
  const { t, lang } = useLang();
  const native = useNativeApp();

  if (limit.kind !== "full") {
    const near = limit.kind === "near";
    return (
      <div className="chat-limit chat-limit--near" role="status">
        <p>
          <b>
            {near
              ? t(limit.period === "week" ? "limit.near_week" : "limit.near_title", {
                  percent: formatNumber(limit.percent, lang),
                })
              : t("limit.pace_title")}
          </b>{" "}
          <span>
            {near ? t("limit.resets", { date: formatDate(limit.resetsAt, lang, DAY) }) : t("limit.pace_body")}
          </span>
        </p>
        {near ? <Link href={MEMBERSHIP_PATH}>{t("usage.title")}</Link> : null}
        <button type="button" aria-label={t("common.dismiss")} onClick={() => onDismiss(limit.id)}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    );
  }

  return (
    <div className="chat-limit chat-limit--full" role="status">
      <Image src="/avatars/kai-level-2.webp" alt="" width={64} height={64} />
      <div className="min-w-0 flex-1">
        <h2>{t(`limit.${limit.period}_title`)}</h2>
        <p>{singleStop(t(`limit.${limit.period}_body`, { date: formatDate(limit.resetsAt, lang, DAY) }))}</p>
        <div className="chat-limit-actions">
          {!topPlan && native === false ? (
            <Link className="chat-limit-cta" href={`${MEMBERSHIP_PATH}#plans`}>
              {t("usage.upgrade")}
            </Link>
          ) : null}
          <Link href={MEMBERSHIP_PATH}>{t("usage.title")}</Link>
        </div>
      </div>
    </div>
  );
}
