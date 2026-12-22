"use client";

import { notFound, useParams } from "next/navigation";

import { useEffect, useState, useRef } from "react";
import { ContactAvatar } from "@/components/ContactAvatar";
import dynamic from "next/dynamic";
import { getContact, type ContactId } from "@/lib/contacts";
import { resolveAvatarEffect } from "@/lib/aura-effects";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { AppHeader } from "@/components/navigation/AppHeader";
import { CoachHeaderStat } from "@/components/chat/CoachHeaderStat";
import { coachPoseSrc } from "@/lib/chat/coach-pose";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { coachAvatarTransitionName } from "@/lib/motion/shared-element";
import { ChatBubbleSkeleton } from "@/components/chat/ChatBubbleSkeleton";

const LiveChatPanel = dynamic(
  () =>
    import("@/components/chat/LiveChatPanel").then((m) => m.LiveChatPanel),
  {
    ssr: false,
    loading: () => <ChatLoadingFallback />,
  },
);

function ChatLoadingFallback() {
  const { t } = useLang();
  return (
    <>
      <ChatBubbleSkeleton />
      <p className="sr-only">{t("chat.loading")}</p>
    </>
  );
}

export default function ChatPage() {
  const { t } = useLang();
  const { isAuthenticated, isLoading: sessionLoading } = useSession();
  const params = useParams();
  const id = params.id as string;
  const contact = getContact(id);

  const [avatarState, setAvatarState] = useState<"idle" | "typing" | "sent">("idle");
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  useKeyboardOffset();

  // Kai için unlock edilmiş level'a göre avatar ve aura rengi
  const { avatar: kaiAvatar, auraColor } = useKai();

  // Keep the header on screen while the keyboard is closed. While it is open,
  // iOS pans the visual viewport to the composer; forcing scroll 0 puts the
  // composer back under the keyboard.
  useEffect(() => {
    const lockViewport = () => {
      if (document.documentElement.hasAttribute("data-keyboard-open")) return;
      if (window.scrollY !== 0 || window.scrollX !== 0) {
        window.scrollTo(0, 0);
      }
    };
    lockViewport();
    window.addEventListener("scroll", lockViewport, { passive: true });
    return () => window.removeEventListener("scroll", lockViewport);
  }, []);

  if (!contact) {
    notFound();
  }

  const contactId = contact.id as ContactId;
  const patternClass = `chat-pattern chat-pattern--${contactId}`;

  const getAvatarSrc = () =>
    coachPoseSrc(contactId, avatarState, contactId === "kai" ? kaiAvatar : contact.avatar);

  // Aura rengine göre efekt tipini belirle
  const getEffect = () => {
    if (contactId !== "kai") return "none" as const;
    return resolveAvatarEffect(auraColor);
  };

  return (
    <div
      className={`phone-shell chat-shell chat-gradient ${patternClass} relative flex h-[100dvh] max-h-[100dvh] flex-col overflow-hidden`}
      data-coach={contactId}
    >

      <AppHeader
        backHref="/messages"
        backLabel={t("nav.back")}
        title={
          <span className="flex min-w-0 items-center justify-center gap-2">
            <span className="shrink-0">
              <ContactAvatar
                src={getAvatarSrc()}
                alt={contact.name}
                size="xs"
                effect={getEffect()}
                auraColor={contactId === "kai" ? auraColor : "default"}
                transitionName={coachAvatarTransitionName(contactId)}
                presence={avatarState}
                coachId={contactId}
              />
            </span>
            <span className="flex min-w-0 flex-col items-start">
              <span className="max-w-full truncate font-semibold text-[var(--fg-1)]">
                {contact.name}
              </span>
              <span className="flex min-w-0 max-w-full items-center gap-1.5 text-xs font-normal text-[var(--fg-3)]">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: contact.color.primary }} />
                <span className="truncate">{t(contact.roleKey as "contact.alex.role")}</span>
              </span>
            </span>
          </span>
        }
        trailing={isAuthenticated ? <CoachHeaderStat coachId={contactId} /> : undefined}
        divider
      />

      <div className="relative z-10 flex flex-1 flex-col overflow-hidden">
        {sessionLoading ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6">
            <div className="h-10 w-full max-w-xs animate-pulse rounded-2xl bg-white/5" />
            <p className="text-xs text-zinc-500">{t("common.loading")}</p>
          </div>
        ) : (
          <LiveChatPanel
            coachId={contactId}
            onCoachTyping={(typing) => {
              if (typing) {
                if (idleTimerRef.current) clearTimeout(idleTimerRef.current);
                setAvatarState("typing");
              } else {
                setAvatarState("sent");
                if (contactId === "kai") {
                  idleTimerRef.current = setTimeout(() => setAvatarState("idle"), 2000);
                }
              }
            }}
          />
        )}
      </div>
    </div>
  );
}
