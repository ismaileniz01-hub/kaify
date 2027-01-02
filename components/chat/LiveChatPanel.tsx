"use client";

import { ChatBubbleSkeleton } from "@/components/chat/ChatBubbleSkeleton";
import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiPost, createIdempotencyKey } from "@/lib/api/client";
import type { ChatMessageDTO } from "@/lib/types/domain.types";
import { CONTACTS } from "@/lib/contacts";
import { ChatRichCard } from "@/components/chat/ChatRichCard";
import { ChatLimitNotice, useChatLimit } from "./ChatLimitNotice";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { ChatPinnedBanner } from "@/components/chat/ChatPinnedBanner";
import { InlineAlert } from "@/components/InlineAlert";
import { EmptyState } from "@/components/EmptyState";
import { CoachStarterChips } from "@/components/chat/CoachStarterChips";
import { PhotoAnalyzeConsentModal } from "@/components/consent/PhotoAnalyzeConsentModal";
import { ImagePickerModal } from "@/components/ImagePickerModal";
import { useLang } from "@/lib/lang-context";
import { useKai } from "@/lib/kai-context";
import { useSession } from "@/lib/session-context";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { CHAT_PHOTO_MAX_SOURCE_BYTES, canAttachChatPhoto } from "@/lib/chat/prepare-chat-photo";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useToast } from "@/components/ui/ToastProvider";
import { ArrowDown, MessageCircle } from "lucide-react";
import { isNearBottom } from "@/lib/chat/scroll-anchor";
import {
  KEYBOARD_INSET_EVENT,
  type KeyboardMeasurement,
} from "@/lib/native/keyboard-inset";
import { shouldReuseIdempotencyKeyOnRetry } from "@/lib/chat/message-lifecycle";
import { consumeChatDraft } from "@/lib/chat/alex-draft";
import { flushOfflineChats, peekOfflineChats, offlineQueueCount } from "@/lib/chat/offline-queue";
import { findLatestPinnableMessage, pinnedCardMetric } from "@/lib/chat/pinned-card";
import { chatDayLabel, shouldOfferQuickReplies, startsNewDay } from "@/lib/chat/day-divider";
import { isBeingWritten, isCoachWriting, latestCoachMessageId } from "@/lib/chat/coach-pose";
import { CoachPresence, useCoachPresence } from "@/components/chat/CoachPresence";
import {
  MESSAGE_RENDER_WINDOW,
  formatMessageTime,
  VISION_COACHES,
  canSelectForDelete,
  type LiveMessage,
  type LiveChatPanelProps,
} from "./live-chat-message";
import { LiveChatMessageRow, type LiveChatRowContext } from "@/components/chat/LiveChatMessageRow";
import { useChatReactions } from "@/components/chat/useChatReactions";
import type { FeedbackReason } from "@/lib/chat/feedback";
import { useChatThreadExtras } from "@/components/chat/useChatThreadExtras";
import { buildReplyText } from "@/lib/chat/reply-quote";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { useSound } from "@/lib/use-sound";
import {
  sendLiveChatText,
  uploadLiveChatPhoto,
  type LiveChatSendDeps,
  type WithoutDeps,
} from "@/components/chat/live-chat-send";

export function LiveChatPanel({ coachId, onCoachTyping }: LiveChatPanelProps) {
  const contact = CONTACTS[coachId];
  const { t, lang } = useLang();
  const { toast } = useToast();
  const { avatar: kaiAvatar } = useKai();
  const { userProfile, refreshHome } = useSession();
  const { play } = useSound();
  const playReact = useCallback(() => play("react"), [play]);
  const { reactions, react, lastReaction } = useChatReactions(playReact);
  const [askReasonId, setAskReasonId] = useState<string | null>(null);
  const lastHeardRef = useRef<string | null>(null);
  const { primary, primaryLight, secondary, ring, shadow } = contact.color;
  const coachAvatar = coachId === "kai" ? kaiAvatar : contact.avatar;
  const userAvatar = userProfile?.avatar;
  const userName = userProfile?.name;
  const [messages, setMessages] = useState<LiveMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [errorUpgrade, setErrorUpgrade] = useState(false);
  const [historyFailed, setHistoryFailed] = useState(false);
  const [historyRequest, setHistoryRequest] = useState(0);
  const { limit, topPlan, refresh: refreshUsage, dismiss: dismissLimit } = useChatLimit();
  // Photos have their own allowance, so Maya and Leo stay reachable when only
  // the chat tokens are used up.
  const composerRests = limit?.kind === "full" && !VISION_COACHES.has(coachId);
  // Deletes are optimistic with a 7s undo window, so the UI never blocks on them.
  const [deleting] = useState(false);
  const [selectingDelete, setSelectingDelete] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const openMenuRef = useRef<HTMLDivElement>(null);
  const [hasPhotoConsent, setHasPhotoConsent] = useState<boolean | null>(null);
  const [photoConsentOpen, setPhotoConsentOpen] = useState(false);
  const pendingPhotoRef = useRef<File | null>(null);
  const photoFileByMsgIdRef = useRef<Map<string, { file: File; note: string }>>(
    new Map(),
  );
  const [composerPhoto, setComposerPhoto] = useState<{
    file: File;
    url: string;
  } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  // The thread flows in once when history first lands; later messages keep
  // their own entrance.
  const [threadSettled, setThreadSettled] = useState(false);
  const threadRef = useRef<HTMLDivElement>(null);
  const stickToBottomRef = useRef(true);
  const renderedCountRef = useRef(0);
  const [showJumpToLatest, setShowJumpToLatest] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [imagePickerOpen, setImagePickerOpen] = useState(false);
  const streamTextRef = useRef("");
  const streamRafRef = useRef<number | null>(null);
  const transferredPreviewRef = useRef<Set<string>>(new Set());
  const sendTextMessageRef = useRef<
    (text: string, options?: { fromQueue?: boolean }) => Promise<boolean>
  >(async () => false);
  /** Synchronous guard: `sending` state is stale inside the queue flush loop. */
  const sendingRef = useRef(false);
  const flushingRef = useRef(false);
  const [queueNotice, setQueueNotice] = useState(false);
  const pendingDeleteTimerRef = useRef<number | null>(null);
  /** Collapsed by default so the pinned card never crowds the thread. */
  const [pinOpen, setPinOpen] = useState(false);

  useEffect(() => {
    const previewUrls = transferredPreviewRef.current;
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
      if (streamRafRef.current !== null) {
        cancelAnimationFrame(streamRafRef.current);
        streamRafRef.current = null;
      }
      for (const url of previewUrls) {
        URL.revokeObjectURL(url);
      }
      previewUrls.clear();
    };
  }, []);

  useEffect(() => {
    const url = composerPhoto?.url;
    const transferred = transferredPreviewRef.current;
    return () => {
      if (url && !transferred.has(url)) {
        URL.revokeObjectURL(url);
      }
    };
  }, [composerPhoto?.url]);

  useEffect(() => {
    if (!openMenuId) return;
    const onPointerDown = (event: PointerEvent) => {
      if (openMenuRef.current?.contains(event.target as Node)) return;
      setOpenMenuId(null);
    };
    document.addEventListener("pointerdown", onPointerDown);
    return () => document.removeEventListener("pointerdown", onPointerDown);
  }, [openMenuId]);

  const retryHistory = useCallback(() => {
    setError(null);
    setHistoryRequest((n) => n + 1);
  }, []);
  useOfflineRetry(() => {
    if (historyFailed && messages.length === 0) retryHistory();
  });

  useEffect(() => {
    let cancelled = false;
    setLoadingHistory(true);
    setHistoryFailed(false);
    apiGet<ChatMessageDTO[]>(`/api/chat/${coachId}?limit=30`)
      .then((history) => {
        if (cancelled) return;
        const mapped: LiveMessage[] = history.map((row) => ({
          id: row.id,
          from: row.sender === "user" ? "user" : "coach",
          text: row.content ?? "",
          time: formatMessageTime(row.createdAt, lang),
          at: row.createdAt,
          messageType: row.messageType,
          payload: row.payload ?? undefined,
          status: "delivered" as const,
        }));
        setMessages(mapped);
      })
      .catch(() => {
        if (cancelled) return;
        setError(t("chat.error.history"));
        setHistoryFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoadingHistory(false);
      });
    return () => {
      cancelled = true;
    };
  }, [coachId, t, lang, historyRequest]);

  useEffect(() => {
    if (loadingHistory || threadSettled) return;
    const timer = window.setTimeout(() => setThreadSettled(true), 1600);
    return () => window.clearTimeout(timer);
  }, [loadingHistory, threadSettled]);

  const wallRef = useRef<HTMLDivElement>(null);
  const onCopied = useCallback(() => toast({ title: t("streak.copied"), tone: "success" }), [toast, t]);
  const { unreadId, replyTo, startReply, cancelReply, copyMessage, keyboardOpen } =
    useChatThreadExtras({ coachId, messages, loadingHistory, listRef, wallRef, onCopied });

  useEffect(() => {
    if (!VISION_COACHES.has(coachId)) return;
    let cancelled = false;
    apiGet<{ photoAnalysis: boolean }>("/api/consent")
      .then((status) => {
        if (!cancelled) setHasPhotoConsent(status.photoAnalysis);
      })
      .catch(() => {
        if (!cancelled) setHasPhotoConsent(false);
      });
    return () => {
      cancelled = true;
    };
  }, [coachId]);

  // A draft left by Home's quick log or the library; ?camera=1 opens the
  // photo picker straight away (Home's meal button).
  useEffect(() => {
    const draft = consumeChatDraft(coachId);
    if (draft) setInput((current) => current || draft);
    const params = new URLSearchParams(window.location.search);
    if (params.get("camera") === "1" && VISION_COACHES.has(coachId)) {
      params.delete("camera");
      const rest = params.toString();
      window.history.replaceState(null, "", `${window.location.pathname}${rest ? `?${rest}` : ""}`);
      setImagePickerOpen(true);
    }
  }, [coachId]);

  useEffect(() => {
    setQueueNotice(offlineQueueCount(coachId) > 0);
    // K-074: send queued messages one by one and drop each only after the
    // server accepted it; stop at the first failure and keep the rest.
    const flush = () => {
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      if (flushingRef.current || peekOfflineChats(coachId).length === 0) return;
      flushingRef.current = true;
      void (async () => {
        try {
          await flushOfflineChats(coachId, (text) =>
            sendTextMessageRef.current(text, { fromQueue: true }),
          );
        } finally {
          flushingRef.current = false;
          setQueueNotice(offlineQueueCount(coachId) > 0);
        }
      })();
    };
    window.addEventListener("online", flush);
    flush();
    return () => window.removeEventListener("online", flush);
  }, [coachId]);

  /** Resolves true once the server accepted the message (K-074). */
  const sendDeps: LiveChatSendDeps = {
    coachId,
    onCoachTyping,
    t,
    lang,
    sending,
    setSending,
    setError,
    setErrorUpgrade,
    onUsageChanged: () => void refreshUsage(),
    setShowJumpToLatest,
    setMessages,
    setQueueNotice,
    stickToBottomRef,
    sendingRef,
    abortRef,
    streamTextRef,
    streamRafRef,
    photoFileByMsgIdRef,
  };

  const sendTextMessage: WithoutDeps<typeof sendLiveChatText> = (...args) =>
    sendLiveChatText(sendDeps, ...args);

  sendTextMessageRef.current = sendTextMessage;

  const scrollToLatest = useCallback((smooth = false) => {
    const list = listRef.current;
    stickToBottomRef.current = true;
    setShowJumpToLatest(false);
    if (!list) return;
    list.scrollTo({ top: list.scrollHeight, behavior: smooth ? "smooth" : "auto" });
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onScroll = () => {
      const atBottom = isNearBottom(list);
      stickToBottomRef.current = atBottom;
      if (atBottom) setShowJumpToLatest(false);
    };
    // Keyboard, composer growth, images and rich cards resize the list or its
    // content without a scroll event; keep the latest message in view.
    const follow = () => {
      if (stickToBottomRef.current) list.scrollTop = list.scrollHeight;
    };
    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(follow);
    observer?.observe(list);
    if (threadRef.current) observer?.observe(threadRef.current);
    const onKeyboard = (event: Event) => {
      if ((event as CustomEvent<KeyboardMeasurement>).detail?.open) {
        setPinOpen(false);
      }
      follow();
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener(KEYBOARD_INSET_EVENT, onKeyboard);
    return () => {
      observer?.disconnect();
      list.removeEventListener("scroll", onScroll);
      window.removeEventListener(KEYBOARD_INSET_EVENT, onKeyboard);
    };
  }, []);

  useEffect(() => {
    const list = listRef.current;
    const grew = messages.length > renderedCountRef.current;
    renderedCountRef.current = messages.length;
    if (!list) return;
    if (stickToBottomRef.current) {
      list.scrollTop = list.scrollHeight;
    } else if (grew) {
      setShowJumpToLatest(true);
    }
  }, [messages, sending]);

  const handleSend = async () => {
    if (sending) return;
    const text = input.trim();
    if (composerPhoto) {
      const file = composerPhoto.file;
      const previewUrl = composerPhoto.url;
      transferredPreviewRef.current.add(previewUrl);
      setComposerPhoto(null);
      setInput("");
      await uploadPhoto(file, { note: text, previewUrl });
      return;
    }
    if (!text) return;
    setInput("");
    const outgoing = replyTo ? buildReplyText(replyTo.text, text) : text;
    cancelReply();
    await sendTextMessage(outgoing);
  };

  const reportCoachMessage = async (messageId: string, text: string) => {
    const excerpt = text.trim().slice(0, 280);
    try {
      await apiPost("/api/support", {
        message: `[AI content report] coach=${coachId} messageId=${messageId}\n${excerpt}`,
      }, { "Idempotency-Key": createIdempotencyKey() });
      toast({ title: t("chat.message.report_sent"), tone: "success" });
    } catch {
      toast({ title: t("chat.message.report_failed"), tone: "error" });
    }
  };

  const rateCoachMessage = async (messageId: string, rating: 1 | -1, reason?: FeedbackReason) => {
    // "Could be better" is saved at once; the reason is an optional second tap.
    setAskReasonId(rating === -1 && !reason ? messageId : null);
    try {
      await apiPost("/api/chat/messages/feedback", { messageId, rating, ...(reason ? { reason } : {}) });
      if (rating === 1 || reason) toast({ title: t("chat.feedback.thanks"), tone: "success" });
    } catch {
      setAskReasonId(null);
      toast({ title: t("chat.feedback.failed"), tone: "error" });
    }
  };

  const handleRetry = (msg: LiveMessage) => {
    if (sending || msg.from !== "user" || msg.status !== "failed") return;
    if (msg.photoRetry) {
      const pending = photoFileByMsgIdRef.current.get(msg.id);
      if (pending) {
        void uploadPhoto(pending.file, {
          existingUserMsgId: msg.id,
          note: pending.note,
        });
      }
      return;
    }
    if (
      shouldReuseIdempotencyKeyOnRetry(msg.status, msg.idempotencyKey)
    ) {
      void sendTextMessage(msg.text, {
        existingUserMsgId: msg.id,
        idempotencyKey: msg.idempotencyKey,
      });
    }
  };

  const enterDeleteSelect = (msg: LiveMessage) => {
    if (!canSelectForDelete(msg) || deleting) return;
    setOpenMenuId(null);
    setSelectingDelete(true);
    setSelectedIds(new Set([msg.id]));
  };

  const toggleDeleteSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const cancelDeleteSelect = () => {
    if (deleting) return;
    setSelectingDelete(false);
    setSelectedIds(new Set());
  };

  const handleDeleteSelected = async () => {
    if (deleting || selectedIds.size === 0) return;
    const ids = [...selectedIds];
    const confirmed =
      typeof window === "undefined"
        ? false
        : window.confirm(t("chat.delete.confirmSelected", { count: ids.length }));
    if (!confirmed) return;

    const previous = messages;
    const removed = new Set(ids);
    setMessages((prev) => prev.filter((item) => !removed.has(item.id)));
    setSelectingDelete(false);
    setSelectedIds(new Set());
    setError(null);

    if (pendingDeleteTimerRef.current) {
      window.clearTimeout(pendingDeleteTimerRef.current);
    }

    const commit = async () => {
      pendingDeleteTimerRef.current = null;
      try {
        await apiPost<{ deletedIds: string[] }>("/api/chat/messages/delete", {
          ids,
        });
      } catch (err) {
        setMessages(previous);
        setError(errorToMessage(err, t));
      }
    };

    pendingDeleteTimerRef.current = window.setTimeout(() => {
      void commit();
    }, 7000);

    toast({
      title: t("chat.delete.deleted"),
      duration: 7000,
      action: {
        label: t("chat.delete.undo"),
        onClick: () => {
          if (pendingDeleteTimerRef.current) {
            window.clearTimeout(pendingDeleteTimerRef.current);
            pendingDeleteTimerRef.current = null;
          }
          setMessages(previous);
        },
      },
    });
  };

  const uploadPhoto: WithoutDeps<typeof uploadLiveChatPhoto> = (...args) =>
    uploadLiveChatPhoto(sendDeps, ...args);

  const attachPhotoToComposer = (file: File) => {
    if (!canAttachChatPhoto(file)) {
      setError(
        file.size > CHAT_PHOTO_MAX_SOURCE_BYTES
          ? t("chat.error.photoSize")
          : t("chat.error.photoFormat"),
      );
      return;
    }
    setError(null);
    setErrorUpgrade(false);
    setComposerPhoto({ file, url: URL.createObjectURL(file) });
  };

  const handlePhoto = (file: File) => {
    if (hasPhotoConsent === false) {
      pendingPhotoRef.current = file;
      setPhotoConsentOpen(true);
      return;
    }
    if (hasPhotoConsent === null) {
      pendingPhotoRef.current = file;
      setPhotoConsentOpen(true);
      return;
    }
    attachPhotoToComposer(file);
  };

  const youLabel = t("chat.a11y.you");
  const visibleMessages = messages.slice(-MESSAGE_RENDER_WINDOW);
  const presence = useCoachPresence(isCoachWriting(visibleMessages));
  const pinned = useMemo(
    () => findLatestPinnableMessage(coachId, messages),
    [coachId, messages],
  );
  const pinnedId = pinned?.id ?? null;
  const pinnedFresh = Boolean(pinned?.fresh);
  // Leo's score chart lives in this banner. Keep it open so the bars are on
  // screen instead of only the written summary in the thread.
  useEffect(() => {
    if (!pinnedId) return;
    if (coachId === "leo" || pinnedFresh) setPinOpen(true);
  }, [coachId, pinnedId, pinnedFresh]);

  // A soft ding when a fresh coach reply has finished arriving.
  useEffect(() => {
    const last = messages[messages.length - 1];
    if (!last || last.from !== "coach" || !last.fresh || isBeingWritten(last)) return;
    if (lastHeardRef.current === last.id) return;
    lastHeardRef.current = last.id;
    play("receive");
  }, [messages, play]);

  const rowContext: LiveChatRowContext = {
    contact,
    coachId,
    t,
    youLabel,
    coachAvatar,
    latestCoachId: latestCoachMessageId(visibleMessages),
    presenceShown: presence !== "hidden",
    userAvatar,
    userName,
    primary,
    primaryLight,
    secondary,
    ring,
    shadow,
    selectingDelete,
    selectedIds,
    toggleDeleteSelect,
    enterDeleteSelect,
    openMenuId,
    openMenuRef,
    setOpenMenuId,
    reportCoachMessage,
    rateCoachMessage: (id, rating, reason) => void rateCoachMessage(id, rating, reason),
    askReasonId,
    handleRetry,
    sending,
    deleting,
    setMessages,
    refreshHome,
    reactions,
    react,
    lastReaction,
    startReply,
    copyMessage,
    // The photo just sent gets a scanning sweep while the coach reads it.
    scanningPhotoId: (() => {
      const lastUser = [...visibleMessages].reverse().find((row) => row.from === "user");
      return sending && lastUser?.photoPreviewUrl ? lastUser.id : null;
    })(),
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      data-keyboard={keyboardOpen ? "open" : undefined}
    >
      <PhotoAnalyzeConsentModal
        open={photoConsentOpen}
        onClose={() => {
          setPhotoConsentOpen(false);
          pendingPhotoRef.current = null;
        }}
        onAccepted={() => {
          setHasPhotoConsent(true);
          setPhotoConsentOpen(false);
          const file = pendingPhotoRef.current;
          pendingPhotoRef.current = null;
          if (file) attachPhotoToComposer(file);
        }}
      />
      <ImagePickerModal
        isOpen={imagePickerOpen}
        onClose={() => setImagePickerOpen(false)}
        onImageSelect={handlePhoto}
      />
      {pinned ? (
        <ChatPinnedBanner
          label={
            coachId === "leo" ? t("chat.pin.analysis") : t("chat.pin.program")
          }
          title={
            coachId === "leo" ? t("analysis.score") : t("workout.weekly_title")
          }
          metric={pinnedCardMetric(coachId, pinned)}
          primary={primary}
          primaryLight={primaryLight}
          ring={ring}
          expanded={pinOpen}
          onToggle={() => setPinOpen((open) => !open)}
        >
          <ChatRichCard
            contactId={coachId}
            messageType={
              pinned.messageType ?? (coachId === "leo" ? "score" : "workout_plan")
            }
            payload={pinned.payload ?? {}}
            fallbackText={pinned.text}
          />
        </ChatPinnedBanner>
      ) : null}
      <div ref={wallRef} className="chat-wall relative flex min-h-0 flex-1 flex-col">
      <div
        ref={listRef}
        className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto overscroll-contain px-4 py-4"
        data-chat-scroller
      >
        {loadingHistory && (
          <>
            <ChatBubbleSkeleton />
            <p className="sr-only">{t("common.loading")}</p>
          </>
        )}
        {error && (
          <InlineAlert
            variant={errorUpgrade ? "info" : "error"}
            message={error}
            dismissLabel={t("common.dismiss")}
            // Only while the thread is still empty: a reload replaces what is on screen.
            onRetry={historyFailed && messages.length === 0 ? retryHistory : undefined}
            actionHref={errorUpgrade ? MEMBERSHIP_PATH : undefined}
            actionLabel={errorUpgrade ? t("usage.upgrade") : undefined}
            onDismiss={() => {
              setError(null);
              setErrorUpgrade(false);
            }}
          />
        )}
        {!loadingHistory && messages.length === 0 && !error && (
          <>
            <EmptyState
              title={t("chat.empty.title")}
              subtitle={t("chat.empty.subtitle")}
              icon={<MessageCircle className="h-5 w-5" aria-hidden />}
              tone="info"
            />
            <CoachStarterChips
              coachId={coachId}
              onPick={(text) => void sendTextMessage(text)}
            />
          </>
        )}
        <div
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label={t("chat.a11y.log")}
        >
          <div
            role="list"
            ref={threadRef}
            className={`flex flex-col ${threadSettled ? "" : "chat-thread--opening"}`}
          >
            {visibleMessages.map((msg, index) => (
              <Fragment key={msg.rowKey ?? msg.id}>
                {startsNewDay(visibleMessages, index) ? (
                  <div role="listitem" className="chat-day">
                    <span>{chatDayLabel(msg.at, lang, t)}</span>
                  </div>
                ) : null}
                {msg.id === unreadId ? (
                  <div role="listitem" className="chat-unread" data-unread-divider>
                    <span>{t("chat.unread")}</span>
                  </div>
                ) : null}
                <LiveChatMessageRow
                  msg={msg}
                  index={index}
                  visibleMessages={visibleMessages}
                  ctx={rowContext}
                />
              </Fragment>
            ))}
          </div>
        </div>
      </div>
      <CoachPresence coachId={coachId} state={presence} idleSrc={coachAvatar} />
      {showJumpToLatest ? (
        <button
          type="button"
          onClick={() => scrollToLatest(true)}
          className="chat-jump-latest absolute bottom-3 left-1/2 z-10 flex min-h-9 -translate-x-1/2 items-center gap-1.5 rounded-full border border-white/15 bg-zinc-900/95 px-3.5 text-xs font-semibold text-white shadow-lg"
        >
          <ArrowDown className="h-3.5 w-3.5" aria-hidden />
          {t("chat.jump_latest")}
        </button>
      ) : null}
      </div>

      {selectingDelete ? (
        <div className="shrink-0 border-t border-white/[0.07] bg-[#07060b]/95 px-3 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-xl">
          <p className="mb-2 text-center text-xs text-zinc-400">
            {t("chat.delete.selectHint")}
          </p>
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={cancelDeleteSelect}
              disabled={deleting}
              className="rounded-full px-4 py-2 text-sm text-zinc-300 hover:bg-white/5 disabled:opacity-50"
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              onClick={() => void handleDeleteSelected()}
              disabled={deleting || selectedIds.size === 0}
              className="rounded-full bg-red-500/90 px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {deleting
                ? t("common.loading")
                : t("chat.delete.deleteCount", { count: selectedIds.size })}
            </button>
          </div>
        </div>
      ) : (
      <>
      {queueNotice ? (
        <p className="px-4 py-2 text-center text-xs text-amber-200">
          {t("chat.queued")}
        </p>
      ) : null}
      {limit ? <ChatLimitNotice limit={limit} topPlan={topPlan} onDismiss={dismissLimit} /> : null}
      {composerRests ? null : (
      <>
      {!loadingHistory &&
      shouldOfferQuickReplies(visibleMessages, {
        busy: sending,
        draft: input,
        hasPhoto: Boolean(composerPhoto),
      }) ? (
        <CoachStarterChips
          coachId={coachId}
          variant="row"
          onPick={(text) => void sendTextMessage(text)}
        />
      ) : null}
      <ChatComposer
        input={input}
        onInputChange={setInput}
        onSend={() => {
          if (!sending && (input.trim() || composerPhoto)) play("send");
          void handleSend();
        }}
        sending={sending}
        showCamera={VISION_COACHES.has(coachId)}
        onCameraClick={() => setImagePickerOpen(true)}
        onVoiceError={setError}
        attachmentPreviewUrl={composerPhoto?.url ?? null}
        onRemoveAttachment={() => setComposerPhoto(null)}
        accentColor={primary}
        replyTo={
          replyTo
            ? {
                author: replyTo.from === "coach" ? contact.name : youLabel,
                text: replyTo.text,
              }
            : null
        }
        onCancelReply={cancelReply}
      />
      </>
      )}
      </>
      )}
    </div>
  );
}
