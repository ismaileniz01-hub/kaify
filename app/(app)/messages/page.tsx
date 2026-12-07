"use client";

import Image from "next/image";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { MessageRow } from "@/components/messages/MessageRow";
import { InlineAlert } from "@/components/InlineAlert";
import { EmptyState } from "@/components/EmptyState";
import { type ContactId } from "@/lib/contacts";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { apiGet, ApiClientError } from "@/lib/api/client";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { canUseTeamChat, isTeamChatPlan } from "@/lib/billing/team-chat-access";
import { errorToMessage } from "@/lib/i18n/api-error";
import { formatInboxTime } from "@/lib/i18n/format";
import type { InboxCoachDTO } from "@/lib/services/messages.service";
import { CONTACTS, CONTACT_LIST } from "@/lib/contacts";
import { AppHeader } from "@/components/navigation/AppHeader";

const INBOX_LOAD_TIMEOUT_MS = 10_000;

function todayLabel(lang: string): string {
  const options = { weekday: "short", day: "numeric", month: "short" } as const;
  try {
    return new Intl.DateTimeFormat(lang, options).format(new Date());
  } catch {
    return new Intl.DateTimeFormat("en", options).format(new Date());
  }
}

export default function MessagesPage() {
  const { lang, t } = useLang();
  const { avatar: kaiAvatar } = useKai();
  const { isAuthenticated, isLoading: sessionLoading, profile } = useSession();
  const [inbox, setInbox] = useState<InboxCoachDTO[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const loadInbox = useCallback(() => {
    if (!isAuthenticated) return;
    setLoading(true);
    setLoadError(null);
    let settled = false;
    const timer = window.setTimeout(() => {
      if (settled) return;
      settled = true;
      setInbox(null);
      setLoadError(t("messages.error.load"));
      setLoading(false);
    }, INBOX_LOAD_TIMEOUT_MS);

    void apiGet<{ inbox: InboxCoachDTO[] }>("/api/messages")
      .then((res) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        setInbox(res.inbox);
      })
      .catch((err) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        setInbox(null);
        const message =
          err instanceof ApiClientError && err.code === "UNAUTHORIZED"
            ? t("messages.error.load")
            : errorToMessage(err, t) || t("messages.error.load");
        setLoadError(message);
      })
      .finally(() => {
        if (!settled) {
          settled = true;
          window.clearTimeout(timer);
        }
        setLoading(false);
      });
  }, [isAuthenticated, t]);

  useOfflineRetry(loadInbox);

  useEffect(() => {
    if (sessionLoading) return;
    if (!isAuthenticated) {
      setInbox(null);
      setLoading(false);
      setLoadError(null);
      return;
    }
    loadInbox();
  }, [isAuthenticated, sessionLoading, loadInbox]);

  const rows =
    inbox ??
    (!isAuthenticated && !sessionLoading
      ? CONTACT_LIST.map((id) => {
          const c = CONTACTS[id];
          return {
            coachId: id,
            name: c.name,
            role: c.roleKey,
            avatarUrl: c.avatar,
            preview: c.previewKey,
            time: c.time,
            createdAt: null,
            unreadCount: c.badge ?? 0,
          };
        })
      : []);

  const localizeField = (value: string) =>
    value.startsWith("contact.") ? t(value as "contact.alex.role") : value;

  const planAllowsTeam = !isAuthenticated || isTeamChatPlan(profile?.tier);
  const teamUnlocked =
    !isAuthenticated ||
    canUseTeamChat({
      tier: profile?.tier,
      teamChatUnlocked: profile?.teamChatUnlocked,
    });

  const showInboxSkeleton =
    (sessionLoading || (isAuthenticated && inbox === null && !loadError)) &&
    !(!isAuthenticated && !sessionLoading);

  return (
    <div className="phone-shell relative flex flex-col">
      <AppHeader
        title={t("nav.messages")}
        trailing={
          <span className="ink-meta shrink-0 whitespace-nowrap pe-1" suppressHydrationWarning>
            {todayLabel(lang)}
          </span>
        }
      />

      <main className="ms-board min-h-0 flex-1 overflow-y-auto">
        {loadError && (
          <InlineAlert
            message={loadError}
            onRetry={loadInbox}
            retryLabel={t("common.retry")}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setLoadError(null)}
          />
        )}

        {showInboxSkeleton && (
          <div className="ink-panel ms-list">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className="ms-row ms-row--ghost" aria-hidden>
                <span className="ms-row__portrait ink-skeleton" />
                <span className="ms-row__text">
                  <span className="ink-skeleton ms-ghost-line" />
                  <span className="ink-skeleton ms-ghost-line ms-ghost-line--short" />
                </span>
              </div>
            ))}
            <p className="sr-only">{t("common.loading")}</p>
          </div>
        )}

        {isAuthenticated && inbox !== null && rows.length === 0 && !loadError && (
          <EmptyState
            title={t("messages.empty.title")}
            subtitle={t("messages.empty.subtitle")}
            className="py-16"
            tone="info"
          />
        )}

        {(!isAuthenticated || inbox !== null) && !sessionLoading && !loading && rows.length > 0 && (
          <div className="ink-panel ms-list">
          {rows.map((row, i) => {
            const id = row.coachId as ContactId;
            const c = CONTACTS[id];
            return (
              <MessageRow
                key={id}
                index={i}
                name={row.name}
                role={localizeField(row.role)}
                preview={localizeField(row.preview)}
                time={
                  row.createdAt
                    ? formatInboxTime(row.createdAt, lang, t)
                    : row.time
                }
                href={`/chat/${id}`}
                coachId={id}
                avatarSrc={id === "kai" ? kaiAvatar : row.avatarUrl || c.avatar}
                badge={row.unreadCount > 0 ? row.unreadCount : undefined}
                color={c.color.primary}
              />
            );
          })}
          </div>
        )}

        {planAllowsTeam && !sessionLoading && (
          <Link
            href={teamUnlocked ? "/chat/team" : "/myaccount"}
            className="ink-panel ms-team ink-press"
            data-locked={teamUnlocked ? undefined : true}
          >
            <div className="ms-team__stack" aria-hidden>
              {(["alex", "maya", "leo", "kai"] as ContactId[]).map((id) => (
                <div
                  key={id}
                  className="ms-team__face"
                >
                  <Image
                    src={id === "kai" ? publicAssetUrl(kaiAvatar) : publicAssetUrl(CONTACTS[id].avatar)}
                    alt=""
                    width={40}
                    height={40}
                    className="h-full w-full object-cover"
                  />
                </div>
              ))}
            </div>
            <div className="min-w-0 flex-1">
              <p className="ms-row__name">{t("messages.team_title")}</p>
              <p className="ink-meta">
                {teamUnlocked ? t("messages.team_sub") : t("messages.team_locked")}
              </p>
            </div>
            <ChevronRight className="ms-row__chevron h-4 w-4 rtl:rotate-180" />
          </Link>
        )}
      </main>
    </div>
  );
}
