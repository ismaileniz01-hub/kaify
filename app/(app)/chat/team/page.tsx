"use client";

import Image from "next/image";
import { ChatMessageText } from "@/components/chat/ChatMessageText";
import { Send, Users } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { EmptyState } from "@/components/EmptyState";
import { CONTACTS, type ContactId } from "@/lib/contacts";
import { useKai } from "@/lib/kai-context";
import { useLang, type LangCode } from "@/lib/lang-context";
import { localeFor } from "@/lib/i18n/format";
import { useSession } from "@/lib/session-context";
import { apiGet, apiPost, ApiClientError } from "@/lib/api/client";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { errorToMessage } from "@/lib/i18n/api-error";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import type { ChatMessageDTO } from "@/lib/types/domain.types";
import { AppHeader } from "@/components/navigation/AppHeader";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import type { Database } from "@/lib/types/database.types";

type TeamMessage = {
  id: string;
  coachId: ContactId;
  text: string;
  time: string;
};

type ChatMessageRow = Database["public"]["Tables"]["chat_messages"]["Row"];
/** Field-encryption marker (lib/security/field-crypto.ts); server-only to decrypt. */
const ENCRYPTED_PREFIX = "kfe1:";

function isMeetingThisWeek(messages: ChatMessageDTO[]): boolean {
  const weekStart = new Date();
  weekStart.setUTCDate(weekStart.getUTCDate() - 7);
  return messages.some(
    (m) =>
      m.messageType === "team_meeting" && new Date(m.createdAt) >= weekStart,
  );
}

function mapDtoToTeamMessage(m: ChatMessageDTO, lang: LangCode): TeamMessage {
  return {
    id: m.id,
    coachId: (m.coachId ?? "kai") as ContactId,
    text: m.content ?? "",
    time: new Date(m.createdAt).toLocaleTimeString(localeFor(lang), {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

function mapRowToTeamMessage(row: ChatMessageRow, lang: LangCode): TeamMessage | null {
  if (row.thread_type !== "team") return null;
  return {
    id: row.id,
    coachId: (row.coach_id ?? "kai") as ContactId,
    text: row.content ?? "",
    time: new Date(row.created_at).toLocaleTimeString(localeFor(lang), {
      hour: "2-digit",
      minute: "2-digit",
    }),
  };
}

export default function TeamChatPage() {
  const { lang, t } = useLang();
  const { avatar: kaiAvatar } = useKai();
  const { isAuthenticated, profile } = useSession();
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [meetingDone, setMeetingDone] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const unlocked =
    !isAuthenticated ||
    canUseTeamChat({
      tier: profile?.tier,
      teamChatUnlocked: profile?.teamChatUnlocked,
    });

  const loadTeam = useCallback(() => {
    if (!isAuthenticated) {
      setLoading(false);
      return;
    }
    if (
      !canUseTeamChat({
        tier: profile?.tier,
        teamChatUnlocked: profile?.teamChatUnlocked,
      })
    ) {
      setLoading(false);
      return;
    }
    setError(null);
    apiGet<{ messages: ChatMessageDTO[] }>("/api/chat/team")
      .then((res) => {
        setMeetingDone(isMeetingThisWeek(res.messages));
        setMessages(res.messages.map((message) => mapDtoToTeamMessage(message, lang)));
      })
      .catch((err) => setError(errorToMessage(err, t) || t("team.error.load")))
      .finally(() => setLoading(false));
  }, [isAuthenticated, lang, profile?.tier, profile?.teamChatUnlocked, t]);

  useOfflineRetry(loadTeam);

  useEffect(() => {
    loadTeam();
  }, [loadTeam]);

  // TD-005: Realtime INSERT fan-out for team thread (deduped vs POST response).
  useEffect(() => {
    if (!isAuthenticated || !profile?.id || !unlocked) return;
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) return;

    let reloadTimer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`team-chat:${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "chat_messages",
          filter: `user_id=eq.${profile.id}`,
        },
        (payload) => {
          const row = payload.new as ChatMessageRow;
          if (typeof row.content === "string" && row.content.startsWith(ENCRYPTED_PREFIX)) {
            // Stored encrypted; only the server can read it. Reload through the
            // API (debounced: one meeting inserts several rows at once).
            if (reloadTimer) clearTimeout(reloadTimer);
            reloadTimer = setTimeout(loadTeam, 400);
            return;
          }
          const mapped = mapRowToTeamMessage(row, lang);
          if (!mapped) return;
          if (row.message_type === "team_meeting") {
            setMeetingDone(true);
          }
          setMessages((prev) => {
            if (prev.some((m) => m.id === mapped.id)) return prev;
            return [...prev, mapped];
          });
        },
      )
      .subscribe();

    return () => {
      if (reloadTimer) clearTimeout(reloadTimer);
      void supabase.removeChannel(channel);
    };
  }, [isAuthenticated, lang, loadTeam, profile?.id, unlocked]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const startMeeting = async () => {
    if (!isAuthenticated || !unlocked || generating || meetingDone) return;
    setGenerating(true);
    setError(null);
    setInfo(null);
    try {
      const res = await apiPost<{ messages: ChatMessageDTO[] }>("/api/chat/team");
      setMeetingDone(true);
      setMessages((prev) => {
        const next = [...prev];
        for (const m of res.messages.map((message) => mapDtoToTeamMessage(message, lang))) {
          if (!next.some((x) => x.id === m.id)) next.push(m);
        }
        return next;
      });
    } catch (e) {
      if (e instanceof ApiClientError && e.code === "CONFLICT") {
        setMeetingDone(true);
        setInfo(t("team.error.meeting_done"));
      } else {
        setError(errorToMessage(e, t));
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="phone-shell messages-gradient relative flex min-h-0 flex-col">
      <AppHeader
        backHref="/messages"
        backLabel={t("nav.back")}
        title={
          <span className="flex flex-col items-center">
            <span>{t("messages.team_title")}</span>
            <span className="text-[10px] text-zinc-500">{t("messages.team_sub")}</span>
          </span>
        }
        trailing={<Users className="me-3 h-5 w-5 text-purple-400" aria-hidden />}
      />

      {!unlocked && (
        <InlineAlert
          variant="info"
          className="mx-4"
          message={
            profile?.tier === "essential"
              ? t("team.locked_plan")
              : t("team.locked")
          }
          dismissLabel={t("common.dismiss")}
        />
      )}

      <main className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 py-4">
        {loading && (
          <div className="space-y-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="h-14 animate-pulse rounded-2xl bg-white/5" aria-hidden />
            ))}
            <p className="sr-only">{t("common.loading")}</p>
          </div>
        )}
        {error && (
          <InlineAlert
            message={error}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setError(null)}
          />
        )}
        {info && (
          <InlineAlert
            variant="info"
            message={info}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setInfo(null)}
          />
        )}
        {!loading && messages.length === 0 && unlocked && !error && (
          <EmptyState
            title={t("team.empty")}
            icon={<Users className="h-5 w-5" aria-hidden />}
          />
        )}
        {messages.map((msg) => {
          const c = CONTACTS[msg.coachId];
          const avatar = msg.coachId === "kai" ? kaiAvatar : c.avatar;
          return (
            <div key={msg.id} className="flex items-end gap-2">
              <div className="h-8 w-8 shrink-0" aria-hidden>
                <Image src={avatar} alt="" width={32} height={32} className="h-full w-full object-contain" />
              </div>
              <div
                className="chat-message-bubble min-w-0 max-w-[min(85%,24rem)] px-3.5 py-2.5 text-sm leading-relaxed text-white"
                style={{
                  borderRadius: "18px 18px 18px 6px",
                  backgroundColor: `${c.color.primary}18`,
                  border: `1px solid ${c.color.ring}`,
                }}
              >
                <p className="mb-0.5 text-[11px] font-bold" style={{ color: c.color.primaryLight }}>{c.name}</p>
                <ChatMessageText text={msg.text} />
                <p className="chat-message-time mt-1 text-zinc-500">{msg.time}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottomRef} />
      </main>

      {unlocked && isAuthenticated && (
        <footer className="shrink-0 space-y-2 px-4 pb-[max(2rem,calc(var(--safe-bottom,0px)+1rem))] pt-2">
          {meetingDone && (
            <p className="text-center text-[11px] text-zinc-500">{t("team.meeting_done_hint")}</p>
          )}
          <button
            type="button"
            onClick={() => void startMeeting()}
            disabled={generating || meetingDone}
            className="flex w-full items-center justify-center gap-2 rounded-full bg-purple-600 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {generating
              ? t("team.generating")
              : meetingDone
                ? t("team.meeting_done_btn")
                : t("team.start")}
          </button>
        </footer>
      )}
    </div>
  );
}
