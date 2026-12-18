/**
 * Sending a chat message and uploading a chat photo, moved out of
 * LiveChatPanel (K-110). The panel passes its state setters and refs in
 * `deps` on every render, so these read exactly what the inline closures did.
 */
import type { Dispatch, RefObject, SetStateAction } from "react";
import type { ContactId } from "@/lib/contacts";
import type { useLang } from "@/lib/lang-context";
import {
  ANALYZE_FETCH_TIMEOUT_MS,
  streamChatMessage,
  apiPost,
  createIdempotencyKey,
} from "@/lib/api/client";
import type { MessageType } from "@/lib/types/database.types";
import {
  ChatPhotoError,
  CHAT_PHOTO_MAX_SOURCE_BYTES,
  canAttachChatPhoto,
  prepareChatPhoto,
} from "@/lib/chat/prepare-chat-photo";
import {
  errorToMessage,
  informativeFailureText,
  photoAnalysisFailureText,
  quotaErrorMessage,
  quotaResourceFromError,
  visionQuotaResourceFromError,
  isAnalyzeQuotaDenied,
} from "@/lib/i18n/api-error";
import { isSoftCoachFailure, isUsableCoachReply } from "@/lib/kaios/coach-retry";
import {
  markMessageDelivered,
  markMessageFailed,
  shouldReuseIdempotencyKeyOnRetry,
} from "@/lib/chat/message-lifecycle";
import { enqueueOfflineChat } from "@/lib/chat/offline-queue";
import { cardPendingIdOf, mergeConfirmationStamp } from "@/lib/analytics/confirmation-payload";
import {
  formatMessageTime,
  VISION_COACHES,
  PERSISTED_ID_RE,
  newPersistedMessageId,
  type LiveMessage,
} from "./live-chat-message";

export type LiveChatSendDeps = {
  coachId: ContactId;
  onCoachTyping: ((typing: boolean) => void) | undefined;
  t: ReturnType<typeof useLang>["t"];
  lang: ReturnType<typeof useLang>["lang"];
  sending: boolean;
  setSending: Dispatch<SetStateAction<boolean>>;
  setError: Dispatch<SetStateAction<string | null>>;
  setErrorUpgrade: Dispatch<SetStateAction<boolean>>;
  /** A message was answered, or refused for its allowance. */
  onUsageChanged: () => void;
  setShowJumpToLatest: Dispatch<SetStateAction<boolean>>;
  setMessages: Dispatch<SetStateAction<LiveMessage[]>>;
  setQueueNotice: Dispatch<SetStateAction<boolean>>;
  stickToBottomRef: RefObject<boolean>;
  sendingRef: RefObject<boolean>;
  abortRef: RefObject<AbortController | null>;
  streamTextRef: RefObject<string>;
  streamRafRef: RefObject<number | null>;
  photoFileByMsgIdRef: RefObject<Map<string, { file: File; note: string }>>;
};

/** The panel-facing signature: the same function without its deps. */
export type WithoutDeps<F> = F extends (deps: LiveChatSendDeps, ...args: infer A) => infer R
  ? (...args: A) => R
  : never;

export async function sendLiveChatText(
  deps: LiveChatSendDeps,
  text: string,
  options?: {
    existingUserMsgId?: string;
    idempotencyKey?: string;
    fromQueue?: boolean;
  },
): Promise<boolean> {
  const {
    coachId,
    onCoachTyping,
    t,
    lang,
    setSending,
    setError,
    setErrorUpgrade,
    onUsageChanged,
    setShowJumpToLatest,
    setMessages,
    setQueueNotice,
    stickToBottomRef,
    sendingRef,
    abortRef,
    streamTextRef,
    streamRafRef,
  } = deps;
  if (!text || sendingRef.current) return false;
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    if (options?.fromQueue) return false;
    enqueueOfflineChat(coachId, text);
    setQueueNotice(true);
    setError(t("chat.queued"));
    return false;
  }

  sendingRef.current = true;
  let accepted = false;
  setSending(true);
  setError(null);
  setErrorUpgrade(false);
  stickToBottomRef.current = true;
  setShowJumpToLatest(false);

  const idempotencyKey =
    options?.idempotencyKey &&
    shouldReuseIdempotencyKeyOnRetry("failed", options.idempotencyKey)
      ? options.idempotencyKey
      : createIdempotencyKey();

  const userMsgId = options?.existingUserMsgId ?? newPersistedMessageId();
  const coachMsgId = `local-coach-${Date.now()}`;

  if (options?.existingUserMsgId) {
    setMessages((prev) => [
      ...prev.map((msg) =>
        msg.id === userMsgId
          ? { ...msg, status: "sending" as const, idempotencyKey }
          : msg,
      ),
      {
        id: coachMsgId,
        from: "coach",
        text: "",
        time: formatMessageTime(undefined, lang),
        streaming: true,
        enter: true,
        fresh: true,
      },
    ]);
  } else {
    const userMsg: LiveMessage = {
      id: userMsgId,
      from: "user",
      text,
      time: formatMessageTime(undefined, lang),
      status: "sending",
      idempotencyKey,
      enter: true,
      fresh: true,
    };
    setMessages((prev) => [
      ...prev,
      userMsg,
      {
        id: coachMsgId,
        from: "coach",
        text: "",
        time: formatMessageTime(undefined, lang),
        streaming: true,
        enter: true,
        fresh: true,
      },
    ]);
  }

  abortRef.current?.abort();
  abortRef.current = new AbortController();
  onCoachTyping?.(true);
  streamTextRef.current = "";

  const failUserMessage = () => {
    setMessages((prev) =>
      markMessageFailed(
        prev.filter((msg) => msg.id !== coachMsgId),
        userMsgId,
      ),
    );
  };

  try {
    await streamChatMessage(
      coachId,
      text,
      {
        onDelta: (content) => {
          if (!streamTextRef.current) onCoachTyping?.(false);
          streamTextRef.current += content;
          if (streamRafRef.current !== null) return;
          streamRafRef.current = window.requestAnimationFrame(() => {
            streamRafRef.current = null;
            const nextText = streamTextRef.current;
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === coachMsgId
                  ? { ...msg, text: nextText, streaming: true }
                  : msg,
              ),
            );
          });
        },
        onDone: (data) => {
          accepted = true;
          if (streamRafRef.current !== null) {
            cancelAnimationFrame(streamRafRef.current);
            streamRafRef.current = null;
          }
          const finalText =
            typeof data.content === "string" && data.content.trim().length > 0
              ? data.content
              : streamTextRef.current || "";
          onUsageChanged();
          const answered = new Map(
            (data.resolvedConfirmations ?? []).map((r) => [r.pendingId, r.status] as const),
          );
          setMessages((prev) =>
            markMessageDelivered(
              prev.map((msg) => {
                // A typed "evet" / "hayır" answered an earlier card: it stops asking.
                const earlierCardId = cardPendingIdOf(msg.payload);
                const earlierStatus = earlierCardId ? answered.get(earlierCardId) : undefined;
                if (earlierStatus && msg.id !== coachMsgId) {
                  return { ...msg, payload: mergeConfirmationStamp(msg.payload, earlierStatus) };
                }
                if (msg.id === coachMsgId) {
                  return {
                    ...msg,
                    id: data.messageId ?? msg.id,
                    text: finalText || msg.text,
                    streaming: false,
                    messageType: data.messageType as MessageType | undefined,
                    payload: data.payload,
                  };
                }
                if (
                  msg.id === userMsgId &&
                  typeof data.userMessageId === "string" &&
                  data.userMessageId.length > 0
                ) {
                  return { ...msg, id: data.userMessageId };
                }
                return msg;
              }),
              typeof data.userMessageId === "string" && data.userMessageId.length > 0
                ? data.userMessageId
                : userMsgId,
            ),
          );
          onCoachTyping?.(false);
        },
        onCard: (data) => {
          setMessages((prev) =>
            prev.map((msg) => {
              const isTarget =
                msg.id === coachMsgId ||
                (data.messageId != null && msg.id === data.messageId);
              if (!isTarget) return msg;
              return {
                ...msg,
                id: data.messageId ?? msg.id,
                streaming: false,
                messageType:
                  (data.messageType as MessageType | undefined) ?? msg.messageType,
                payload: data.payload ?? msg.payload,
              };
            }),
          );
        },
        onError: (code, details) => {
          const err = { code, details };
          if (quotaResourceFromError(err)) {
            onUsageChanged();
            onCoachTyping?.(false);
            failUserMessage();
            return;
          }
          if (isSoftCoachFailure(code, details)) {
            accepted = true;
            if (streamRafRef.current !== null) {
              cancelAnimationFrame(streamRafRef.current);
              streamRafRef.current = null;
            }
            const streamed = streamTextRef.current.trim();
            const kept = isUsableCoachReply(streamed)
              ? streamed
              : informativeFailureText({ code, details }, t);
            setMessages((prev) =>
              markMessageDelivered(
                prev.map((msg) =>
                  msg.id === coachMsgId
                    ? { ...msg, text: kept, streaming: false }
                    : msg,
                ),
                userMsgId,
              ),
            );
            onCoachTyping?.(false);
            return;
          }
          setErrorUpgrade(false);
          setError(errorToMessage(err, t));
          onCoachTyping?.(false);
          failUserMessage();
        },
      },
      abortRef.current.signal,
      idempotencyKey,
      PERSISTED_ID_RE.test(userMsgId) ? userMsgId : undefined,
      lang,
    );
  } catch {
    setError(t("chat.error.send"));
    onCoachTyping?.(false);
    failUserMessage();
  } finally {
    onCoachTyping?.(false);
    sendingRef.current = false;
    setSending(false);
  }
  return accepted;
}

export async function uploadLiveChatPhoto(
  deps: LiveChatSendDeps,
  file: File,
  options?: { existingUserMsgId?: string; note?: string; previewUrl?: string },
) {
  const {
    coachId,
    onCoachTyping,
    t,
    lang,
    sending,
    setSending,
    setError,
    setErrorUpgrade,
    setShowJumpToLatest,
    setMessages,
    stickToBottomRef,
    photoFileByMsgIdRef,
  } = deps;
  if (!VISION_COACHES.has(coachId) || sending) return;

  if (!canAttachChatPhoto(file)) {
    setError(
      file.size > CHAT_PHOTO_MAX_SOURCE_BYTES
        ? t("chat.error.photoSize")
        : t("chat.error.photoFormat"),
    );
    return;
  }

  setSending(true);
  setError(null);
  setErrorUpgrade(false);
  stickToBottomRef.current = true;
  setShowJumpToLatest(false);
  onCoachTyping?.(true);

  const caption = options?.note?.trim() ?? "";
  const photoUserId = options?.existingUserMsgId ?? newPersistedMessageId();
  const coachPlaceholderId = `photo-coach-${Date.now()}`;
  photoFileByMsgIdRef.current.set(photoUserId, { file, note: caption });

  if (options?.existingUserMsgId) {
    setMessages((prev) => [
      ...prev.map((msg) =>
        msg.id === photoUserId
          ? { ...msg, status: "sending" as const, photoRetry: true }
          : msg,
      ),
      {
        id: coachPlaceholderId,
        from: "coach",
        text: "",
        time: formatMessageTime(undefined, lang),
        streaming: true,
        enter: true,
        fresh: true,
      },
    ]);
  } else {
    setMessages((prev) => [
      ...prev,
      {
        id: photoUserId,
        from: "user",
        text: caption || t("chat.photo.sent"),
        time: formatMessageTime(undefined, lang),
        status: "sending",
        photoRetry: true,
        photoPreviewUrl: options?.previewUrl,
        enter: true,
        fresh: true,
      },
      {
        id: coachPlaceholderId,
        from: "coach",
        text: "",
        time: formatMessageTime(undefined, lang),
        streaming: true,
        enter: true,
        fresh: true,
      },
    ]);
  }

  const clearTyping = () => {
    onCoachTyping?.(false);
    setSending(false);
  };

  const failPhotoMessage = () => {
    setMessages((prev) =>
      markMessageFailed(
        prev.filter((msg) => msg.id !== coachPlaceholderId),
        photoUserId,
      ).map((msg) =>
        msg.id === photoUserId ? { ...msg, photoRetry: true } : msg,
      ),
    );
  };

  try {
    const prepared = await prepareChatPhoto(file);
    const analysis = await apiPost<
      | {
          quotaExceeded: true;
          resource: "maya_photo" | "leo_photo" | "text_tokens";
        }
          | {
          summary: string;
          messageId: string | null;
          userMessageId?: string | null;
          analysis: unknown;
          confirmation?: {
            pendingId: string;
            summary: string;
            card?: Record<string, unknown>;
            content: string;
            messageId: string;
          } | null;
        }
    >(`/api/chat/${coachId}/analyze`, {
      imageBase64: prepared.base64,
      mimeType: prepared.mimeType,
      locale: lang,
      ...(caption ? { note: caption.slice(0, 500) } : {}),
      ...(PERSISTED_ID_RE.test(photoUserId)
        ? { clientMessageId: photoUserId }
        : {}),
    }, undefined, {
      timeoutMs: ANALYZE_FETCH_TIMEOUT_MS,
      retry: false,
    });

    if (isAnalyzeQuotaDenied(analysis)) {
      const text = quotaErrorMessage(analysis.resource, t);
      setErrorUpgrade(true);
      setError(text);
      photoFileByMsgIdRef.current.delete(photoUserId);
      setMessages((prev) =>
        markMessageDelivered(
          prev.map((msg) =>
            msg.id === coachPlaceholderId
              ? { ...msg, text, streaming: false }
              : msg.id === photoUserId
                ? { ...msg, photoRetry: undefined }
                : msg,
          ),
          photoUserId,
        ),
      );
      return;
    }

    photoFileByMsgIdRef.current.delete(photoUserId);
    const persistedPhotoUserId =
      typeof analysis.userMessageId === "string" && analysis.userMessageId.length > 0
        ? analysis.userMessageId
        : photoUserId;
    setMessages((prev) =>
      markMessageDelivered(
        prev.map((msg) =>
          msg.id === coachPlaceholderId
            ? {
                ...msg,
                id: analysis.messageId ?? coachPlaceholderId,
                text: analysis.summary,
                streaming: false,
                messageType: coachId === "leo" ? "score" : "analysis",
                payload: {
                  analysis: analysis.analysis,
                  ...(analysis.confirmation
                    ? {
                        // Full card (numbers included) so the boxes are not empty.
                        confirmation: analysis.confirmation.card ?? {
                          pendingId: analysis.confirmation.pendingId,
                          summary: analysis.confirmation.summary,
                        },
                      }
                    : {}),
                },
              }
            : msg.id === photoUserId
              ? { ...msg, id: persistedPhotoUserId, photoRetry: undefined }
              : msg,
        ),
        persistedPhotoUserId,
      ),
    );
  } catch (err) {
    if (err instanceof ChatPhotoError) {
      const text =
        err.code === "too_large"
          ? t("chat.error.photoSize")
          : t("chat.error.photoFormat");
      setError(text);
      failPhotoMessage();
    } else {
      const quota = visionQuotaResourceFromError(coachId, err);
      if (quota) {
        const text = quotaErrorMessage(quota, t);
        setErrorUpgrade(true);
        setError(text);
        photoFileByMsgIdRef.current.delete(photoUserId);
        setMessages((prev) =>
          markMessageDelivered(
            prev.map((msg) =>
              msg.id === coachPlaceholderId
                ? { ...msg, text, streaming: false }
                : msg.id === photoUserId
                  ? { ...msg, photoRetry: undefined }
                  : msg,
            ),
            photoUserId,
          ),
        );
      } else {
        const text = photoAnalysisFailureText(err, t);
        setErrorUpgrade(false);
        setMessages((prev) =>
          markMessageFailed(
            prev.map((msg) =>
              msg.id === coachPlaceholderId
                ? { ...msg, text, streaming: false }
                : msg,
            ),
            photoUserId,
          ),
        );
      }
    }
  } finally {
    clearTyping();
  }
}
