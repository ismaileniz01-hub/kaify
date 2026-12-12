"use client";

import { useCallback, useEffect, useRef, useState, type RefObject } from "react";
import {
  KEYBOARD_INSET_EVENT,
  type KeyboardMeasurement,
} from "@/lib/native/keyboard-inset";
import { firstUnreadId, latestAt, readSeen, writeSeen } from "@/lib/chat/unread";
import type { LiveMessage } from "./live-chat-message";

/** The wallpaper drifts at this share of the scroll, for a little depth. */
const WALL_RATE = 0.3;
const WALL_TILE = 24;

/**
 * The thread's smaller habits, kept out of the panel: where "New messages"
 * goes, the reply being written, copying, the drifting wallpaper and whether
 * the keyboard is up.
 */
export function useChatThreadExtras({
  coachId,
  messages,
  loadingHistory,
  listRef,
  wallRef,
  onCopied,
}: {
  coachId: string;
  messages: LiveMessage[];
  loadingHistory: boolean;
  listRef: RefObject<HTMLDivElement | null>;
  wallRef: RefObject<HTMLDivElement | null>;
  onCopied: () => void;
}) {
  // The last visit as it was when this thread opened; later reads move on.
  const [seenAtOpen, setSeenAtOpen] = useState<string | null>(null);
  const [replyTo, setReplyTo] = useState<LiveMessage | null>(null);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const scrolledToUnread = useRef(false);

  useEffect(() => {
    setSeenAtOpen(readSeen(coachId));
    setReplyTo(null);
    scrolledToUnread.current = false;
  }, [coachId]);

  useEffect(() => {
    if (loadingHistory) return;
    const newest = latestAt(messages);
    if (newest) writeSeen(coachId, newest);
  }, [coachId, loadingHistory, messages]);

  const unreadId = loadingHistory ? null : firstUnreadId(messages, seenAtOpen);

  // Open at the divider, not the bottom, when there is something new.
  useEffect(() => {
    if (!unreadId || scrolledToUnread.current) return;
    scrolledToUnread.current = true;
    const frame = window.requestAnimationFrame(() => {
      const divider = listRef.current?.querySelector<HTMLElement>("[data-unread-divider]");
      divider?.scrollIntoView({ block: "start" });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [unreadId, listRef]);

  useEffect(() => {
    const list = listRef.current;
    const wall = wallRef.current;
    if (!list || !wall) return;
    let frame = 0;
    const onScroll = () => {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        const shift = (list.scrollTop * WALL_RATE) % WALL_TILE;
        wall.style.setProperty("--wall-y", `${-shift}px`);
      });
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      list.removeEventListener("scroll", onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [listRef, wallRef]);

  useEffect(() => {
    const onKeyboard = (event: Event) =>
      setKeyboardOpen(Boolean((event as CustomEvent<KeyboardMeasurement>).detail?.open));
    window.addEventListener(KEYBOARD_INSET_EVENT, onKeyboard);
    return () => window.removeEventListener(KEYBOARD_INSET_EVENT, onKeyboard);
  }, []);

  const startReply = useCallback((msg: LiveMessage) => {
    setReplyTo(msg);
    document.querySelector<HTMLInputElement>(".chat-composer input[type=text]")?.focus();
  }, []);

  const copyMessage = useCallback(
    (text: string) => {
      void navigator.clipboard
        ?.writeText(text)
        .then(onCopied)
        .catch(() => {
          // Clipboard refused (permissions); nothing to undo.
        });
    },
    [onCopied],
  );

  return {
    unreadId,
    replyTo,
    startReply,
    cancelReply: useCallback(() => setReplyTo(null), []),
    copyMessage,
    keyboardOpen,
  };
}
