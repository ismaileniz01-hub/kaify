"use client";

import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import { useUsage } from "@/components/usage/use-usage";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { formatDate, formatNumber, formatTime, singleStop } from "@/lib/i18n/format";
import type { QuotaResource } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import type { UsageStatusDTO } from "@/lib/types/domain.types";

/** One message reserves this much (CHAT_TOKEN_RESERVE on the server). */
const MESSAGE_RESERVE = 500;
const DISMISSED_KEY = "kaify.usage.near";

export type ChatLimit =
  | { kind: "near"; percent: number; resetsAt: string; id: string }
  | { kind: "month"; resetsAt: string }
  | { kind: "day"; resetsAt: string };

export function nextUtcMidnight(now = new Date()): string {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1)).toISOString();
}

/** What chat should say about the allowance, if anything. */
export function chatLimitOf(
  usage: UsageStatusDTO | null,
  dayResetsAt: string | null,
  dismissed: string | null,
  now = Date.now(),
): ChatLimit | null {
  const node = usage?.tier ? usage.textTokens : null;
  if (node && node.remaining < MESSAGE_RESERVE && Date.parse(node.resetsAt) > now) {
    return { kind: "month", resetsAt: node.resetsAt };
  }
  if (dayResetsAt && Date.parse(dayResetsAt) > now) return { kind: "day", resetsAt: dayResetsAt };
  if (!node || node.percent < 80) return null;
  // Said once at 80% and once more at 95%, per usage month.
  const id = `${node.resetsAt.slice(0, 10)}:${node.percent >= 95 ? 95 : 80}`;
  if (id === dismissed) return null;
  return { kind: "near", percent: Math.min(99, Math.floor(node.percent)), resetsAt: node.resetsAt, id };
}

function readDismissed(): string | null {
  try {
    return localStorage.getItem(DISMISSED_KEY);
  } catch {
    return null;
  }
}

/** Allowance state for one open chat. */
export function useChatLimit() {
  const { usage, refresh } = useUsage();
  const [dayResetsAt, setDayResetsAt] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState<string | null>(null);
  const [, wake] = useState(0);
  useEffect(() => setDismissed(readDismissed()), []);

  const limit = chatLimitOf(usage, dayResetsAt, dismissed);

  // Open the composer again by itself when the allowance starts over.
  const resetsAt = limit && limit.kind !== "near" ? limit.resetsAt : null;
  useEffect(() => {
    if (!resetsAt) return;
    const wait = Math.min(Math.max(Date.parse(resetsAt) - Date.now(), 0) + 1_000, 2 ** 31 - 1);
    const timer = window.setTimeout(() => {
      wake((n) => n + 1);
      void refresh();
    }, wait);
    return () => window.clearTimeout(timer);
  }, [refresh, resetsAt]);

  /** The server refused a message for its allowance. */
  const onRefused = useCallback(
    (resource: QuotaResource) => {
      if (resource === "daily_ai_tokens") setDayResetsAt(nextUtcMidnight());
      void refresh();
    },
    [refresh],
  );

  const dismiss = useCallback((id: string) => {
    setDismissed(id);
    try {
      localStorage.setItem(DISMISSED_KEY, id);
    } catch {
      // Private mode: it stays hidden for this visit.
    }
  }, []);

  return { limit, refresh, onRefused, dismiss, topPlan: usage?.tier === "premium_max" };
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
  const date = formatDate(limit.resetsAt, lang, { day: "numeric", month: "long" });

  if (limit.kind === "near") {
    return (
      <div className="chat-limit chat-limit--near" role="status">
        <p>
          <b>{t("limit.near_title", { percent: formatNumber(limit.percent, lang) })}</b>{" "}
          <span>{t("limit.resets", { date })}</span>
        </p>
        <Link href={MEMBERSHIP_PATH}>{t("usage.title")}</Link>
        <button type="button" aria-label={t("common.dismiss")} onClick={() => onDismiss(limit.id)}>
          <X className="h-4 w-4" aria-hidden />
        </button>
      </div>
    );
  }

  const month = limit.kind === "month";
  return (
    <div className="chat-limit chat-limit--full" role="status">
      <Image src="/avatars/kai-level-2.webp" alt="" width={64} height={64} />
      <div className="min-w-0 flex-1">
        <h2>{t(month ? "limit.month_title" : "limit.day_title")}</h2>
        <p>{month ? singleStop(t("limit.month_body", { date })) : t("limit.day_body", { time: formatTime(limit.resetsAt, lang) })}</p>
        <div className="chat-limit-actions">
          {month && !topPlan && native === false ? (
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
