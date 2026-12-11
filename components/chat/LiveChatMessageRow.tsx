"use client";

/**
 * One message in LiveChatPanel's thread: avatar, bubble, menu, delete
 * checkbox, retry, confirmation card. Split out of LiveChatPanel (K-110);
 * the panel passes its state and handlers in `ctx`.
 */
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { Contact, ContactId } from "@/lib/contacts";
import type { useLang } from "@/lib/lang-context";
import type { useSession } from "@/lib/session-context";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { ChatRichCard } from "@/components/chat/ChatRichCard";
import { AnalyticsConfirmationCard } from "@/components/chat/AnalyticsConfirmationCard";
import { ChatMessageText } from "@/components/chat/ChatMessageText";
import { stripWrittenScoreDump } from "@/lib/chat/score-message-text";
import { ChatDeliveryTicks } from "@/components/chat/ChatDeliveryTicks";
import { chatBubbleEnterClass } from "@/lib/chat/message-motion";
import { Check, Heart } from "lucide-react";
import { ChatAvatarSlot, CoachChatAvatar, UserChatAvatar } from "@/components/chat/ChatAvatar";
import { chatBubbleRadius, chatGroupPosition } from "@/lib/chat/message-groups";
import { coachPoseSrc } from "@/lib/chat/coach-pose";
import { emojiOnlyCount } from "@/lib/chat/emoji-only";
import {
  isLeoScoreMessage,
  MessageOverflowMenu,
  canSelectForDelete,
  type LiveMessage,
} from "./live-chat-message";

export type LiveChatRowContext = {
  contact: Contact;
  coachId: ContactId;
  t: ReturnType<typeof useLang>["t"];
  youLabel: string;
  coachAvatar: string;
  /** The newest coach message; its avatar steps aside for the presence figure. */
  latestCoachId: string | null;
  /** The Snapchat-style coach figure is standing at the bottom left. */
  presenceShown: boolean;
  userAvatar: string | null | undefined;
  userName: string | null | undefined;
  primary: string;
  primaryLight: string;
  secondary: string;
  ring: string;
  shadow: string;
  selectingDelete: boolean;
  selectedIds: Set<string>;
  toggleDeleteSelect: (id: string) => void;
  enterDeleteSelect: (msg: LiveMessage) => void;
  openMenuId: string | null;
  openMenuRef: RefObject<HTMLDivElement | null>;
  setOpenMenuId: Dispatch<SetStateAction<string | null>>;
  reportCoachMessage: (messageId: string, text: string) => Promise<void>;
  handleRetry: (msg: LiveMessage) => void;
  sending: boolean;
  deleting: boolean;
  setMessages: Dispatch<SetStateAction<LiveMessage[]>>;
  refreshHome: ReturnType<typeof useSession>["refreshHome"];
  /** Coach messages the user double-tapped a heart on (this device only). */
  hearts: Set<string>;
  toggleHeart: (id: string) => void;
};

type Props = {
  msg: LiveMessage;
  index: number;
  visibleMessages: LiveMessage[];
  ctx: LiveChatRowContext;
};

export function LiveChatMessageRow({ msg, index, visibleMessages, ctx }: Props) {
  const {
    contact,
    coachId,
    t,
    youLabel,
    coachAvatar,
    latestCoachId,
    presenceShown,
    userAvatar,
    userName,
    primaryLight,
    selectingDelete,
    selectedIds,
    toggleDeleteSelect,
    enterDeleteSelect,
    openMenuId,
    openMenuRef,
    setOpenMenuId,
    reportCoachMessage,
    handleRetry,
    sending,
    deleting,
    setMessages,
    refreshHome,
    hearts,
    toggleHeart,
  } = ctx;
  const isCoach = msg.from === "coach";
  const side = isCoach ? "coach" : "user";
  const isTyping = isCoach && msg.streaming && msg.text === "";
  const isStreamingText = isCoach && msg.streaming && msg.text !== "";
  const isFailed = msg.status === "failed";
  const group = chatGroupPosition(visibleMessages, index);
  const authorLabel = isCoach ? contact.name : youLabel;
  const bubbleAriaLabel = isFailed
    ? `${authorLabel}: ${msg.text}. ${t("chat.message.failed")}`
    : `${authorLabel}: ${msg.text}`;

  const canSelect = canSelectForDelete(msg);
  const selected = selectedIds.has(msg.id);
  const canReport =
    isCoach && !msg.streaming && Boolean(msg.id) && !String(msg.id).startsWith("local-");
  const showMenu = !selectingDelete && (canSelect || canReport);
  // The photo has its own entrance; stacking both reads as overlap.
  const enterMotion = Boolean(msg.enter) && !msg.photoPreviewUrl;
  const canHeart = isCoach && !isTyping && !msg.streaming && !selectingDelete;
  const hearted = isCoach && hearts.has(msg.id);
  const leoCard = isCoach && isLeoScoreMessage(msg);
  // One to three emoji alone are shown large, without a bubble.
  const emojis =
    !isTyping && !msg.photoPreviewUrl && !leoCard ? emojiOnlyCount(msg.text) : 0;
  // Time and ticks tuck into the end of the last line, as in most messengers.
  const inlineMeta = !isTyping && !emojis && !leoCard && msg.text.trim() !== "";

  return (
    <div
      role="listitem"
      className={`flex items-end gap-2 ${isCoach ? "justify-start" : "justify-end"} ${
        index === 0 ? "" : group.first ? "mt-3" : "mt-0.5"
      }`}
      onClick={
        selectingDelete && canSelect
          ? () => toggleDeleteSelect(msg.id)
          : undefined
      }
    >
      {selectingDelete && canSelect && (
        // K-080: a real checkbox, so keyboard and screen-reader
        // users can pick messages to delete (44px target).
        <button
          type="button"
          role="checkbox"
          aria-checked={selected}
          aria-label={t("chat.delete.select_message", { author: authorLabel })}
          onClick={(event) => {
            event.stopPropagation();
            toggleDeleteSelect(msg.id);
          }}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-400"
        >
          <span
            aria-hidden
            className={`flex h-5 w-5 items-center justify-center rounded-full border ${
              selected
                ? "border-emerald-400 bg-emerald-500 text-white"
                : "border-zinc-500 bg-transparent"
            }`}
          >
            {selected ? <Check className="h-3 w-3" /> : null}
          </span>
        </button>
      )}
      {isCoach && (
        <ChatAvatarSlot coach>
          {group.last && !(presenceShown && msg.id === latestCoachId) ? (
            <CoachChatAvatar
              src={publicAssetUrl(coachPoseSrc(coachId, "idle", coachAvatar))}
            />
          ) : null}
        </ChatAvatarSlot>
      )}
      <div
        className={`flex min-w-0 max-w-[min(78%,22rem)] flex-col ${
          isCoach ? "items-start" : "items-end"
        }`}
      >
          <>
            <div
              className={`chat-bubble ${chatBubbleEnterClass(side, enterMotion)} relative px-3.5 py-2 ${
                isTyping ? "min-h-[2.75rem]" : ""
              } ${
                isFailed ? "chat-bubble-shake opacity-80 ring-1 ring-red-400/50" : ""
              } ${
                // A reply that arrived this session glows once as it lands.
                isCoach && msg.fresh && !msg.streaming ? "chat-bubble--landed" : ""
              }`}
              onAnimationEnd={(event) => {
                if (!msg.enter) return;
                if (!event.animationName.startsWith("message-in")) return;
                setMessages((prev) =>
                  prev.map((row) =>
                    row.id === msg.id ? { ...row, enter: false } : row,
                  ),
                );
              }}
              aria-label={isTyping ? undefined : bubbleAriaLabel}
              aria-busy={isTyping || isStreamingText || undefined}
              aria-invalid={isFailed || undefined}
              data-side={side}
              data-tail={group.last && !isTyping && !emojis ? "" : undefined}
              data-emoji={emojis || undefined}
              onDoubleClick={canHeart ? () => toggleHeart(msg.id) : undefined}
              style={{ borderRadius: chatBubbleRadius(side, group.last, group.first) }}
            >
              {isTyping ? (
                <span className="flex items-center gap-2 py-0.5">
                  <span className="typing-dot" style={{ backgroundColor: primaryLight }} aria-hidden />
                  <span className="typing-dot" style={{ backgroundColor: primaryLight }} aria-hidden />
                  <span className="typing-dot" style={{ backgroundColor: primaryLight }} aria-hidden />
                  <span className="text-xs text-zinc-300">
                    {t("chat.thinking")}
                  </span>
                </span>
              ) : (
              <>
              {msg.photoPreviewUrl ? (
                <div className="chat-photo-in mb-2 aspect-[4/3] w-56 max-w-full overflow-hidden rounded-xl bg-black/25">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={msg.photoPreviewUrl}
                    alt=""
                    className="h-full w-full object-cover"
                  />
                </div>
              ) : null}
              {isCoach && !isStreamingText && isLeoScoreMessage(msg) ? (
                <ChatRichCard
                  contactId={coachId}
                  messageType={msg.messageType ?? "score"}
                  payload={msg.payload ?? {}}
                  fallbackText={msg.text}
                />
              ) : null}
              <ChatMessageText
                text={
                  isCoach && isLeoScoreMessage(msg)
                    ? stripWrittenScoreDump(msg.text)
                    : msg.text
                }
                streaming={isStreamingText}
                typeIn={isCoach && Boolean(msg.fresh)}
                metaSpace={inlineMeta}
              />
              <div
                className={
                  inlineMeta
                    ? "chat-meta"
                    : emojis
                      ? "chat-meta--below"
                      : "mt-1 flex items-center gap-1.5"
                }
              >
                <p className="chat-message-time inline-flex items-center opacity-60">
                  {msg.time}
                  {!isCoach ? <ChatDeliveryTicks status={msg.status} /> : null}
                </p>
                {showMenu ? (
                  <MessageOverflowMenu
                    open={openMenuId === msg.id}
                    menuRef={openMenuId === msg.id ? openMenuRef : undefined}
                    label={t("chat.message.menu")}
                    deleteLabel={t("chat.delete.action")}
                    deleting={deleting}
                    align="end"
                    onToggle={() =>
                      setOpenMenuId((current) =>
                        current === msg.id ? null : msg.id,
                      )
                    }
                    onDelete={canSelect ? () => enterDeleteSelect(msg) : undefined}
                    reportLabel={canReport ? t("chat.message.report") : undefined}
                    onReport={
                      canReport
                        ? () => void reportCoachMessage(msg.id, msg.text)
                        : undefined
                    }
                  />
                ) : null}
              </div>
              </>
              )}
              {hearted ? (
                <span className="chat-heart" aria-hidden>
                  <Heart className="h-3 w-3" fill="currentColor" />
                </span>
              ) : null}
            </div>
            {isTyping ? (
              <p className="sr-only" aria-live="polite">
                {t("chat.a11y.typing", { name: contact.name })}
              </p>
            ) : null}
            {isFailed && (
              <div
                role="status"
                className="mt-1.5 flex items-center justify-end gap-2"
              >
                <span className="text-[11px] text-red-300/90">
                  {t("chat.message.failed")}
                </span>
                <button
                  type="button"
                  onClick={() => handleRetry(msg)}
                  disabled={sending}
                  className="rounded-md px-2 py-0.5 text-[11px] font-medium text-red-200 underline-offset-2 hover:underline disabled:opacity-50"
                >
                  {t("chat.message.retry")}
                </button>
              </div>
            )}
            {isCoach &&
            msg.payload &&
            typeof msg.payload === "object" &&
            "confirmation" in (msg.payload as object) ? (
              <AnalyticsConfirmationCard
                payload={
                  (msg.payload as {
                    confirmation: {
                      pendingId: string;
                      summary: string;
                      status?: "pending" | "confirmed" | "rejected";
                    };
                  }).confirmation
                }
                onResolved={(status) => {
                  setMessages((prev) =>
                    prev.map((item) => {
                      if (item.id !== msg.id || !item.payload || typeof item.payload !== "object") {
                        return item;
                      }
                      const payload = item.payload as {
                        confirmation?: Record<string, unknown>;
                      };
                      return {
                        ...item,
                        payload: {
                          ...payload,
                          saved: status === "confirmed",
                          confirmation: {
                            ...(payload.confirmation ?? {}),
                            status,
                          },
                        },
                      };
                    }),
                  );
                  void refreshHome();
                }}
              />
            ) : null}
            {isCoach && !msg.streaming && !isLeoScoreMessage(msg) ? (
              <ChatRichCard
                contactId={coachId}
                messageType={msg.messageType ?? "text"}
                payload={msg.payload ?? {}}
                fallbackText={msg.text}
              />
            ) : null}
          </>
      </div>
      {!isCoach && (
        <ChatAvatarSlot>
          {group.last ? (
            <UserChatAvatar
              src={userAvatar ? publicAssetUrl(userAvatar) : null}
              name={userName}
            />
          ) : null}
        </ChatAvatarSlot>
      )}
    </div>
  );
}
