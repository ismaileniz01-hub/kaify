"use client";

import { IdCard } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { HelpAnswers } from "@/components/support/HelpAnswers";
import { SupportThread } from "@/components/support/SupportThread";
import { AppVersion, useAppVersion } from "@/components/settings/AppVersion";
import { SettingsGroup, SettingsPage, SettingsRow } from "@/components/settings/SettingsKit";
import { useSavedMark } from "@/components/settings/use-saved-mark";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";
import { apiGet, apiPost } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import type { SupportTicketDTO } from "@/lib/services/support.service";
import { useSession } from "@/lib/session-context";
import type { SupportTopic } from "@/lib/support/subject";
import { copyText } from "@/lib/ui/copy-text";

/** An open screen looks for an answer this often. */
const REFRESH_MS = 20_000;

/** Help: answers to the common questions first, then a talk with the team. */
export default function ContactSupportPage() {
  const { t } = useLang();
  const { profile } = useSession();
  const appVersion = useAppVersion();
  const { saved, markSaved } = useSavedMark();
  useScrollFocusedInputIntoView();
  const [ticket, setTicket] = useState<SupportTicketDTO | null>(null);
  const [error, setError] = useState<{ text: string; load: boolean } | null>(null);
  const sending = useRef(false);

  const load = useCallback(
    (quiet = false) => {
      void apiGet<SupportTicketDTO>("/api/support")
        .then((next) => {
          // An older answer must not wipe the message that is being sent.
          if (sending.current) return;
          setTicket(next);
          setError((current) => (current?.load ? null : current));
        })
        .catch((err) => {
          if (!quiet) setError({ text: errorToMessage(err, t) || t("support.error.load"), load: true });
        });
    },
    [t],
  );

  useOfflineRetry(load);
  useEffect(() => load(), [load]);

  const talking = Boolean(ticket?.messages.length);
  useEffect(() => {
    if (!talking) return;
    const refresh = () => {
      if (document.visibilityState === "visible") load(true);
    };
    const timer = window.setInterval(refresh, REFRESH_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [load, talking]);

  const send = async (message: string, topic: SupportTopic | null): Promise<boolean> => {
    if (sending.current) return false;
    sending.current = true;
    setError(null);
    try {
      const next = await apiPost<SupportTicketDTO>("/api/support", {
        message,
        ...(topic ? { topic } : {}),
        ...(appVersion ? { appVersion } : {}),
      });
      setTicket(next);
      return true;
    } catch (err) {
      setError({ text: errorToMessage(err, t) || t("support.error.send"), load: false });
      return false;
    } finally {
      sending.current = false;
    }
  };

  const thread = (
    <SupportThread
      key="thread"
      ticket={ticket}
      index={talking ? 0 : 2}
      onSend={send}
    />
  );
  const answers = <HelpAnswers key="answers" index={1} />;

  return (
    <SettingsPage
      title={t("settings.help")}
      error={error?.text}
      onDismissError={() => setError(null)}
      onRetry={error?.load ? () => load() : undefined}
    >
      {talking ? [thread, answers] : [answers, thread]}

      {profile?.id ? (
        <SettingsGroup index={3}>
          <SettingsRow
            icon={IdCard}
            tone="plain"
            label={t("support.user_id")}
            hint={saved === "id" ? t("support.copied") : <span className="hc-id">{profile.id}</span>}
            saved={saved === "id"}
            copies
            onClick={() => {
              void copyText(profile.id).then((ok) => ok && markSaved("id"));
            }}
          />
        </SettingsGroup>
      ) : null}

      <div className="st-footer">
        <AppVersion />
      </div>
    </SettingsPage>
  );
}
