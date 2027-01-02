"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { ChatComposer } from "@/components/chat/ChatComposer";
import { TeamFaces, TeamThread } from "@/components/chat/team/TeamThread";
import { useTeamChat } from "@/components/chat/team/use-team-chat";
import { AppHeader } from "@/components/navigation/AppHeader";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { canUseTeamChat } from "@/lib/billing/team-chat-access";
import { formatDate } from "@/lib/i18n/format";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import { useSession } from "@/lib/session-context";
import { nextTeamMeetingDate } from "@/lib/team/meeting-week";

export default function TeamChatPage() {
  const { lang, t } = useLang();
  const { avatar: kaiAvatar } = useKai();
  const { isAuthenticated, isLoading, profile } = useSession();
  const native = useNativeApp();
  useKeyboardOffset();
  const allowed = isAuthenticated && canUseTeamChat(profile?.tier);
  const { messages, loading, typing, error, loadFailed, open, say, reload, clearError } = useTeamChat(profile?.id, allowed);
  const [input, setInput] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);
  const waiting = isLoading || (allowed && loading);
  const locked = !isLoading && isAuthenticated && !allowed;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [messages.length, typing]);

  const send = () => {
    const text = input.trim();
    if (!text || typing) return;
    setInput("");
    void say(text);
  };

  return (
    <div className="phone-shell chat-shell team-shell relative flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden">
      <AppHeader
        backHref="/messages"
        backLabel={t("nav.back")}
        title={
          <span className="flex min-w-0 flex-col items-center">
            <span className="font-semibold text-[var(--fg-1)]">{t("messages.team_title")}</span>
            <span className="text-xs font-normal text-[var(--fg-3)]">{t("messages.team_sub")}</span>
          </span>
        }
        divider
      />

      {waiting ? (
        <div className="flex flex-1 flex-col gap-3 px-4 py-5" aria-busy>
          {[0, 1, 2].map((i) => (
            <div key={i} className="ink-skeleton h-14 w-3/4 rounded-2xl" aria-hidden />
          ))}
          <p className="sr-only">{t("common.loading")}</p>
        </div>
      ) : locked ? (
        <main className="team-intro">
          <TeamFaces kaiAvatar={kaiAvatar} />
          <h2>{t("team.locked.title")}</h2>
          <p>{t("team.locked.body")}</p>
          {native === false ? (
            <Link href={`${MEMBERSHIP_PATH}#plans`} className="team-action">
              {t("usage.upgrade")}
            </Link>
          ) : null}
        </main>
      ) : (
        <>
          <main className="chat-thread min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <TeamThread
              messages={messages}
              typing={typing}
              kaiAvatar={kaiAvatar}
              user={{ name: profile?.displayName, avatarUrl: profile?.avatarUrl }}
              onRetry={(message) => void say(message.text)}
            />
            {!open && !typing ? (
              <section className="team-intro team-intro--thread">
                {messages.length === 0 ? <TeamFaces kaiAvatar={kaiAvatar} /> : null}
                <h2>{t("team.intro.title")}</h2>
                <ol>
                  <li>{t("team.intro.open")}</li>
                  <li>{t("team.intro.review")}</li>
                  <li>{t("team.intro.decide")}</li>
                </ol>
              </section>
            ) : null}
            {open && !typing && messages.at(-1)?.decision ? (
              <p className="team-next">
                {t("team.next", { date: formatDate(nextTeamMeetingDate(), lang, { weekday: "long", day: "numeric", month: "long" }) })}
              </p>
            ) : null}
            <div ref={bottomRef} />
          </main>

          {error || notice ? (
            <InlineAlert
              className="mx-4 mb-2"
              message={(error ?? notice)!}
              onRetry={error && loadFailed ? () => void reload() : undefined}
              onDismiss={() => {
                clearError();
                setNotice(null);
              }}
            />
          ) : null}

          {open || (typing && messages.length > 0) ? (
            <ChatComposer input={input} onInputChange={setInput} onSend={send} sending={typing !== null} onVoiceError={setNotice} />
          ) : (
            <footer className="team-start">
              <button type="button" className="team-action" onClick={() => void say()} disabled={!allowed || typing !== null}>
                {t("team.start")}
              </button>
            </footer>
          )}
        </>
      )}
    </div>
  );
}
