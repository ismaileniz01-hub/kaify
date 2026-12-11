"use client";

import type { CSSProperties } from "react";
import { COACH_STARTERS } from "@/lib/chat/starters";
import type { ContactId } from "@/lib/contacts";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";

/**
 * The coach's suggested prompts: wrapped under the empty state, or as a
 * sideways-scrolling row of quick replies over the composer.
 */
export function CoachStarterChips({
  coachId,
  onPick,
  variant = "wrap",
}: {
  coachId: ContactId;
  onPick: (text: string) => void;
  variant?: "wrap" | "row";
}) {
  const { t } = useLang();
  const starters = COACH_STARTERS[coachId];
  if (variant === "row") {
    return (
      <div className="chat-quick" role="group">
        {starters.map((starter, i) => (
          <button
            key={starter.id}
            type="button"
            className="chat-quick__chip"
            style={{ "--i": i } as CSSProperties}
            onClick={() => {
              void hapticSelection();
              onPick(t(starter.promptKey as "chat.starter.kai.today"));
            }}
          >
            {t(starter.promptKey as "chat.starter.kai.today")}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className="mt-3 flex flex-wrap gap-2">
      {coachId === "leo" ? (
        <p className="w-full text-xs text-zinc-500">{t("chat.starter.leo.safety")}</p>
      ) : null}
      {starters.map((starter) => (
        <button
          key={starter.id}
          type="button"
          onClick={() => {
            void hapticSelection();
            onPick(t(starter.promptKey as "chat.starter.kai.today"));
          }}
          className="min-h-11 rounded-full border border-white/15 bg-white/5 px-3 py-2 text-xs text-zinc-200"
        >
          {t(starter.promptKey as "chat.starter.kai.today")}
        </button>
      ))}
    </div>
  );
}
