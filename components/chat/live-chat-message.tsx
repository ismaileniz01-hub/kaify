"use client";

/**
 * Message model and small helpers for LiveChatPanel (split out for K-110).
 */
import { type CSSProperties, type Ref } from "react";
import { createIdempotencyKey } from "@/lib/api/client";
import type { MessageType } from "@/lib/types/database.types";
import type { ContactId } from "@/lib/contacts";
import { formatTime } from "@/lib/i18n/format";
import { MoreVertical, ThumbsDown, ThumbsUp } from "lucide-react";
import { type MessageDeliveryStatus } from "@/lib/chat/message-lifecycle";
import { isLeoAnalysisMessage } from "@/lib/chat/pinned-card";

/** Keep DOM light when long threads accumulate locally after send. */
export const MESSAGE_RENDER_WINDOW = 48;

export type LiveMessage = {
  id: string;
  from: "user" | "coach";
  text: string;
  time: string;
  /** When it was sent (ISO); missing for messages sent this session. */
  at?: string;
  streaming?: boolean;
  messageType?: MessageType;
  payload?: unknown;
  status?: MessageDeliveryStatus;
  idempotencyKey?: string;
  /** Local-only: photo upload that can be retried. */
  photoRetry?: boolean;
  /** Blob URL shown on the bubble until the photo leaves the composer. */
  photoPreviewUrl?: string;
  /** Play enter motion once (in-session messages only). */
  enter?: boolean;
  /** This-session message — coach copy types in instead of popping. */
  fresh?: boolean;
  /** The coach has finished writing a fresh reply (the last word is on the page). */
  written?: boolean;
  /** The id this bubble started with. The saved id replaces `id`, and a new key would draw the bubble again. */
  rowKey?: string;
};

/** The message was saved: it takes the server's id and stays the same bubble. */
export function withSavedId(msg: LiveMessage, id: string | null | undefined): LiveMessage {
  return id && id !== msg.id ? { ...msg, id, rowKey: msg.rowKey ?? msg.id } : msg;
}

export function isLeoScoreMessage(msg: LiveMessage): boolean {
  return isLeoAnalysisMessage(msg);
}

export type LiveChatPanelProps = {
  coachId: ContactId;
  onCoachTyping?: (typing: boolean) => void;
};

export function formatMessageTime(
  iso: string | undefined,
  lang: Parameters<typeof formatTime>[1],
): string {
  return formatTime(iso ?? new Date(), lang);
}

export const VISION_COACHES = new Set<ContactId>(["maya", "leo"]);

export const PERSISTED_ID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function newPersistedMessageId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return createIdempotencyKey();
}

/**
 * Lives in the bubble's meta row; the menu is positioned against the bubble
 * (which is `relative`) and opens upward over the bubble, toward the screen
 * edge the bubble hugs, so the newest message's menu never drops under the
 * composer. A long press on the bubble opens it too. Coach messages get a
 * row of reactions on top.
 */
export function MessageOverflowMenu({
  open,
  menuRef,
  label,
  deleteLabel,
  deleting,
  align,
  onToggle,
  onDelete,
  reportLabel,
  onReport,
  goodLabel,
  onGood,
  badLabel,
  onBad,
  replyLabel,
  onReply,
  copyLabel,
  onCopy,
  reactions,
}: {
  open: boolean;
  menuRef?: Ref<HTMLDivElement>;
  label: string;
  deleteLabel: string;
  deleting: boolean;
  align: "start" | "end";
  onToggle: () => void;
  /** Missing when the message cannot be deleted (not saved yet). */
  onDelete?: () => void;
  /** Coach messages can be reported from the same menu. */
  reportLabel?: string;
  onReport?: () => void;
  goodLabel?: string;
  onGood?: () => void;
  badLabel?: string;
  onBad?: () => void;
  replyLabel?: string;
  onReply?: () => void;
  copyLabel?: string;
  onCopy?: () => void;
  reactions?: { options: readonly string[]; current?: string; onPick: (emoji: string) => void };
}) {
  const pick = (event: { stopPropagation: () => void }, run: () => void) => {
    event.stopPropagation();
    onToggle();
    run();
  };
  return (
    <div ref={menuRef} className="contents">
      <button
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={(event) => {
          event.stopPropagation();
          onToggle();
        }}
        className="-my-2 -me-2 ms-auto flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white/70 transition-colors hover:bg-white/10 hover:text-white"
      >
        <MoreVertical className="h-3.5 w-3.5" aria-hidden />
      </button>
      {open ? (
        <div
          role="menu"
          className={`chat-menu absolute bottom-9 z-20 min-w-[11rem] overflow-hidden rounded-2xl border border-white/10 bg-zinc-900/95 py-1 shadow-xl backdrop-blur-sm ${
            align === "start" ? "start-0" : "end-0"
          }`}
        >
          {reactions ? (
            <div className="chat-menu__reactions">
              {reactions.options.map((emoji, i) => (
                <button
                  key={emoji}
                  role="menuitemradio"
                  aria-checked={reactions.current === emoji}
                  type="button"
                  className="chat-menu__emoji"
                  style={{ "--i": i } as CSSProperties}
                  onClick={(event) => pick(event, () => reactions.onPick(emoji))}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : null}
          {onReply && replyLabel ? (
            <button
              role="menuitem"
              type="button"
              onClick={(event) => pick(event, onReply)}
              className="w-full px-3 py-2 text-start text-sm text-zinc-200 transition-colors hover:bg-white/5"
            >
              {replyLabel}
            </button>
          ) : null}
          {onCopy && copyLabel ? (
            <button
              role="menuitem"
              type="button"
              onClick={(event) => pick(event, onCopy)}
              className="w-full px-3 py-2 text-start text-sm text-zinc-200 transition-colors hover:bg-white/5"
            >
              {copyLabel}
            </button>
          ) : null}
          {[
            { label: goodLabel, run: onGood, icon: ThumbsUp },
            { label: badLabel, run: onBad, icon: ThumbsDown },
          ].map(({ label: text, run, icon: Icon }) =>
            run && text ? (
              <button
                key={text}
                role="menuitem"
                type="button"
                onClick={(event) => pick(event, run)}
                className="flex w-full items-center gap-2 px-3 py-2 text-start text-sm text-zinc-200 transition-colors hover:bg-white/5"
              >
                <Icon className="h-4 w-4" aria-hidden />
                {text}
              </button>
            ) : null,
          )}
          {onReport && reportLabel ? (
            <button
              role="menuitem"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onToggle();
                onReport();
              }}
              className="w-full px-3 py-2 text-start text-sm text-zinc-200 transition-colors hover:bg-white/5"
            >
              {reportLabel}
            </button>
          ) : null}
          {onDelete ? (
            <button
              role="menuitem"
              type="button"
              onClick={(event) => {
                event.stopPropagation();
                onDelete();
              }}
              disabled={deleting}
              className="w-full px-3 py-2 text-start text-sm text-red-300 transition-colors hover:bg-white/5 disabled:opacity-50"
            >
              {deleteLabel}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

export function canSelectForDelete(msg: LiveMessage): boolean {
  return (
    !msg.streaming &&
    msg.status !== "sending" &&
    PERSISTED_ID_RE.test(msg.id)
  );
}
