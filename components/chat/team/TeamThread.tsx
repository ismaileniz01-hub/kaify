"use client";

import { Fragment } from "react";
import { ChatAvatarSlot, CoachChatAvatar, UserChatAvatar } from "@/components/chat/ChatAvatar";
import { ChatMessageText } from "@/components/chat/ChatMessageText";
import { coachPoseSrc } from "@/lib/chat/coach-pose";
import { chatDayLabel, startsNewDay } from "@/lib/chat/day-divider";
import { chatBubbleRadius, chatGroupPosition } from "@/lib/chat/message-groups";
import { chatBubbleEnterClass } from "@/lib/chat/message-motion";
import { CONTACTS, type ContactId } from "@/lib/contacts";
import { formatTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { publicAssetUrl } from "@/lib/public-asset-url";
import type { TeamDecision } from "@/lib/team/decision";
import type { TeamMessage } from "./use-team-chat";

export const TEAM: ContactId[] = ["alex", "maya", "leo", "kai"];

export function TeamFaces({ kaiAvatar }: { kaiAvatar: string }) {
  return (
    <span className="team-faces" aria-hidden>
      {TEAM.map((id) => (
        <span key={id} data-coach={id}>
          <CoachChatAvatar src={publicAssetUrl(coachPoseSrc(id, "idle", id === "kai" ? kaiAvatar : CONTACTS[id].avatar))} />
        </span>
      ))}
    </span>
  );
}

function DecisionCard({ decision }: { decision: TeamDecision }) {
  const { t } = useLang();
  return (
    <div className="team-decision">
      <h2>{t("team.decision.title")}</h2>
      <p>{decision.summary}</p>
      {decision.priorities.length ? (
        <ol>
          {decision.priorities.map((line, i) => (
            <li key={i}>{line}</li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

export function TeamThread({
  messages,
  typing,
  kaiAvatar,
  user,
  onRetry,
}: {
  messages: TeamMessage[];
  typing: ContactId | "team" | null;
  kaiAvatar: string;
  user: { name?: string | null; avatarUrl?: string | null } | null | undefined;
  onRetry: (message: TeamMessage) => void;
}) {
  const { t, lang } = useLang();
  const face = (id: ContactId) => publicAssetUrl(coachPoseSrc(id, "idle", id === "kai" ? kaiAvatar : CONTACTS[id].avatar));

  return (
    <div role="list" className="flex flex-col">
      {messages.map((msg, index) => {
        const mine = msg.from === "user";
        const side = mine ? "user" : "coach";
        const group = chatGroupPosition(messages, index);
        const coach = mine ? null : CONTACTS[msg.from as ContactId];
        return (
          <Fragment key={msg.id}>
            {startsNewDay(messages, index) ? (
              <div role="listitem" className="chat-day">
                <span>{chatDayLabel(msg.at, lang, t)}</span>
              </div>
            ) : null}
            {msg.decision ? (
              <div role="listitem" className={msg.fresh ? "animate-message--coach" : undefined}>
                <DecisionCard decision={msg.decision} />
              </div>
            ) : (
              <div
                role="listitem"
                data-coach={mine ? undefined : msg.from}
                className={`team-row flex items-end gap-2 ${mine ? "justify-end" : "justify-start"} ${
                  index === 0 ? "" : group.first ? "mt-3" : "mt-0.5"
                }`}
              >
                {coach ? <ChatAvatarSlot coach>{group.last ? <CoachChatAvatar src={face(msg.from as ContactId)} /> : null}</ChatAvatarSlot> : null}
                <div className={`flex min-w-0 max-w-[min(78%,22rem)] flex-col ${mine ? "items-end" : "items-start"}`}>
                  <div
                    className={`chat-bubble ${chatBubbleEnterClass(side, Boolean(msg.fresh))} relative px-3.5 py-2 ${
                      msg.failed ? "chat-bubble-shake opacity-80 ring-1 ring-red-400/50" : ""
                    }`}
                    data-side={side}
                    data-tail={group.last ? "" : undefined}
                    aria-invalid={msg.failed || undefined}
                    style={{ borderRadius: chatBubbleRadius(side, group.last, group.first) }}
                  >
                    {coach && group.first ? <p className="team-name">{coach.name}</p> : null}
                    <ChatMessageText
                      text={msg.text}
                      writer={msg.fresh && !mine ? (msg.from as ContactId) : undefined}
                      metaSpace={formatTime(new Date(msg.at), lang)}
                    />
                    <p className="chat-meta chat-message-time">{formatTime(new Date(msg.at), lang)}</p>
                  </div>
                  {msg.failed ? (
                    <div role="status" className="mt-1.5 flex items-center gap-2">
                      <span className="text-[11px] text-red-300/90">{t("chat.message.failed")}</span>
                      <button type="button" className="team-retry" onClick={() => onRetry(msg)}>
                        {t("common.retry")}
                      </button>
                    </div>
                  ) : null}
                </div>
                {mine ? <ChatAvatarSlot>{group.last ? <UserChatAvatar src={user?.avatarUrl} name={user?.name} /> : null}</ChatAvatarSlot> : null}
              </div>
            )}
          </Fragment>
        );
      })}

      {typing ? (
        <div className="team-row mt-3 flex items-end gap-2" data-coach={typing === "team" ? undefined : typing} role="listitem">
          {typing === "team" ? (
            <TeamFaces kaiAvatar={kaiAvatar} />
          ) : (
            <ChatAvatarSlot coach>
              <CoachChatAvatar src={face(typing)} />
            </ChatAvatarSlot>
          )}
          <div className="chat-bubble flex min-h-[2.75rem] items-center gap-1.5 px-3.5 py-2" data-side="coach" style={{ borderRadius: chatBubbleRadius("coach", true) }}>
            <span className="typing-dot" aria-hidden />
            <span className="typing-dot" aria-hidden />
            <span className="typing-dot" aria-hidden />
            <span className="sr-only" aria-live="polite">
              {typing === "team" ? t("team.typing") : t("chat.a11y.typing", { name: CONTACTS[typing].name })}
            </span>
          </div>
        </div>
      ) : null}
    </div>
  );
}
