"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { apiGet, apiPost, ApiClientError } from "@/lib/api/client";
import type { ContactId } from "@/lib/contacts";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import { parseTeamDecisionText, TEAM_DECISION_INTENT, type TeamDecision } from "@/lib/team/decision";
import { teamMeetingWeekKey } from "@/lib/team/meeting-week";
import { prefersReducedMotion, writingTimeMs } from "@/lib/chat/typed-reveal";
import type { ChatMessageDTO } from "@/lib/types/domain.types";

export type TeamMessage = {
  id: string;
  from: ContactId | "user";
  text: string;
  at: string;
  decision: TeamDecision | null;
  /** Arrived while the page is open: it pops in. */
  fresh?: boolean;
  failed?: boolean;
};

type TurnResult = { messages: ChatMessageDTO[] };

/** Coaches answer one after the other, not all in one blink. */
const NEXT_COACH_MS = 1_100;

export function toTeamMessage(row: ChatMessageDTO): TeamMessage {
  const text = row.content ?? "";
  const intent = (row.payload as { intent?: unknown } | null)?.intent;
  return {
    id: row.id,
    from: row.sender === "user" ? "user" : ((row.coachId ?? "kai") as ContactId),
    text,
    at: row.createdAt,
    decision: intent === TEAM_DECISION_INTENT ? parseTeamDecisionText(text) : null,
  };
}

/** This week's meeting has begun: same week as on the server (from Sunday, UTC). */
export function meetingIsOpen(messages: TeamMessage[], now = new Date()): boolean {
  const start = Date.parse(`${teamMeetingWeekKey(now)}T00:00:00Z`);
  return messages.some((m) => m.from !== "user" && Date.parse(m.at) >= start);
}

export function useTeamChat(userId: string | null | undefined, enabled: boolean) {
  const { t } = useLang();
  const [messages, setMessages] = useState<TeamMessage[]>([]);
  const [loading, setLoading] = useState(true);
  /** Whose dots are showing while an answer is on its way. */
  const [typing, setTyping] = useState<ContactId | "team" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const busy = useRef(false);
  const alive = useRef(true);
  const known = useRef(new Set<string>());
  useEffect(() => {
    known.current = new Set(messages.map((m) => m.id));
  }, [messages]);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!enabled || busy.current) return;
    try {
      const { messages: rows } = await apiGet<TurnResult>("/api/chat/team");
      if (!alive.current || busy.current) return;
      setMessages(rows.map(toTeamMessage));
      setError(null);
      setLoadFailed(false);
    } catch (err) {
      if (!alive.current) return;
      setError(errorToMessage(err, t) || t("team.error.load"));
      setLoadFailed(true);
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [enabled, t]);

  useOfflineRetry(() => void load());
  useEffect(() => void load(), [load]);

  // Another device wrote in this thread. Rows are encrypted, so ask the server.
  useEffect(() => {
    if (!enabled || !userId) return;
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const channel = supabase
      .channel(`team-chat:${userId}`)
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "chat_messages", filter: `user_id=eq.${userId}` },
        (change) => {
          if ((change.new as { thread_type?: string }).thread_type !== "team") return;
          if (timer) clearTimeout(timer);
          timer = setTimeout(() => void load(), 400);
        },
      )
      .subscribe();
    return () => {
      if (timer) clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [enabled, load, userId]);

  /** Opens the meeting without a text; with one it answers the team. */
  const say = useCallback(
    async (text?: string) => {
      if (!enabled || busy.current) return;
      busy.current = true;
      setError(null);
      const mine: TeamMessage | null = text
        ? { id: `local-${Date.now()}`, from: "user", text, at: new Date().toISOString(), decision: null, fresh: true }
        : null;
      if (mine) setMessages((now) => [...now.filter((m) => !m.failed), mine]);
      setTyping(mine ? "team" : "kai");
      try {
        const { messages: rows } = await apiPost<TurnResult>("/api/chat/team", text ? { message: text } : undefined);
        const answers = rows.map(toTeamMessage).filter((m) => !known.current.has(m.id));
        for (const [i, answer] of answers.entries()) {
          if (i > 0) {
            // The coach before has to finish writing first.
            const before = answers[i - 1]!;
            const writing =
              before.from === "user" || prefersReducedMotion() ? 0 : writingTimeMs(before.text, before.from);
            setTyping(null);
            await new Promise((done) => setTimeout(done, writing));
            if (!alive.current) return;
            setTyping(answer.from === "user" ? null : answer.from);
            await new Promise((done) => setTimeout(done, NEXT_COACH_MS));
          }
          if (!alive.current) return;
          setMessages((now) => [...now, { ...answer, fresh: true }]);
        }
      } catch (err) {
        if (!alive.current) return;
        const alreadyMet = err instanceof ApiClientError && err.code === "CONFLICT";
        setError(alreadyMet ? t("team.error.meeting_done") : errorToMessage(err, t));
        if (mine) setMessages((now) => now.map((m) => (m.id === mine.id ? { ...m, failed: true } : m)));
      } finally {
        busy.current = false;
        if (alive.current) setTyping(null);
      }
    },
    [enabled, t],
  );

  const open = useMemo(() => meetingIsOpen(messages), [messages]);
  return { messages, loading, typing, error, loadFailed, open, say, reload: load, clearError: () => setError(null) };
}
