"use client";

import type { useLang } from "@/lib/lang-context";
import { FEEDBACK_REASONS, type FeedbackReason } from "@/lib/chat/feedback";

/** Shown under a reply after "could be better": one tap says why. */
export function CoachFeedbackReasons({
  t,
  onPick,
}: {
  t: ReturnType<typeof useLang>["t"];
  onPick: (reason: FeedbackReason) => void;
}) {
  return (
    <div role="group" aria-label={t("chat.feedback.why")} className="mt-1.5 flex flex-wrap items-center gap-1.5">
      <span className="text-xs text-zinc-300">{t("chat.feedback.why")}</span>
      {FEEDBACK_REASONS.map((reason) => (
        <button
          key={reason}
          type="button"
          onClick={() => onPick(reason)}
          className="min-h-9 rounded-full border border-white/15 bg-white/5 px-3 text-xs text-zinc-100 transition-colors hover:bg-white/10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          {t(`chat.feedback.${reason}`)}
        </button>
      ))}
    </div>
  );
}
