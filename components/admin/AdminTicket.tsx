"use client";

import { ArrowUp, Loader2, UserRound } from "lucide-react";
import { useParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { SettingsGroup, SettingsPage, SettingsRow } from "@/components/settings/SettingsKit";
import { SupportMessages } from "@/components/support/SupportMessages";
import { apiPatch, apiPost } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import type { AdminSupportThread } from "@/lib/services/support.service";
import { tierLabel } from "./tier-label";
import { useAdminData } from "./use-admin-data";

const REFRESH_MS = 60_000;

/** One conversation: the member, the messages, ready answers and the reply. */
export function AdminTicket() {
  const { id } = useParams<{ id: string }>();
  const { t } = useLang();
  const { data, setData, error, setError, reload } = useAdminData<AdminSupportThread>(
    `/api/admin/support?ticketId=${encodeURIComponent(id)}`,
    "admin.support.error",
  );
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const working = useRef(false);

  useEffect(() => {
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible" && !working.current) reload();
    }, REFRESH_MS);
    return () => window.clearInterval(timer);
  }, [reload]);

  const run = async (action: () => Promise<AdminSupportThread>, failed: string): Promise<boolean> => {
    if (working.current) return false;
    working.current = true;
    setBusy(true);
    setError(null);
    try {
      setData(await action());
      return true;
    } catch {
      setError(t(failed));
      return false;
    } finally {
      working.current = false;
      setBusy(false);
    }
  };

  const send = async () => {
    const message = reply.trim();
    if (!message) return;
    const sent = await run(
      () => apiPost<AdminSupportThread>("/api/admin/support", { ticketId: id, message }),
      "admin.support.reply_error",
    );
    if (sent) setReply("");
  };

  const ticket = data?.ticket;
  const closed = ticket?.status === "closed";

  return (
    <SettingsPage
      title={ticket?.userName ?? t("admin.home.support")}
      backHref="/admin/support"
      error={error}
      onDismissError={() => setError(null)}
      onRetry={data ? undefined : reload}
    >
      {!data || !ticket ? (
        error ? null : <div className="ink-skeleton st-hero-skeleton" aria-hidden />
      ) : (
        <>
          <SettingsGroup>
            <SettingsRow
              icon={UserRound}
              tone="leo"
              label={ticket.userEmail ?? ticket.userName}
              hint={[
                t(`support.topic.${ticket.topic}`),
                tierLabel(data.member?.tier ?? null, t),
                data.member?.locale,
                ticket.client,
              ]
                .filter(Boolean)
                .join(" · ")}
              href={`/admin/users/${ticket.userId}`}
            />
          </SettingsGroup>

          <SettingsGroup index={1}>
            <div className="hc-thread">
              <SupportMessages messages={data.messages} side="admin" memberName={ticket.userName} />
              <div className="hc-topics" role="group" aria-label={t("admin.support.quick")}>
                {Object.entries(data.quickReplies).map(([key, text]) => (
                  <button
                    key={key}
                    type="button"
                    className="hc-topic"
                    title={t("admin.support.quick_note")}
                    onClick={() => setReply(text)}
                  >
                    {t(`admin.support.quick.${key}`)}
                  </button>
                ))}
              </div>
              <div className="hc-compose" data-keyboard-scope>
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  rows={3}
                  maxLength={4000}
                  placeholder={t("admin.support.reply_placeholder")}
                  aria-label={t("admin.support.reply_placeholder")}
                  className="st-input st-input--field"
                />
                <button
                  type="button"
                  data-keyboard-cta
                  className="hc-send"
                  disabled={busy || !reply.trim()}
                  aria-label={t("support.send")}
                  onClick={() => void send()}
                >
                  {busy ? (
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden />
                  ) : (
                    <ArrowUp className="h-5 w-5" strokeWidth={2.2} aria-hidden />
                  )}
                </button>
              </div>
            </div>
          </SettingsGroup>

          <button
            type="button"
            className="ink-button"
            disabled={busy}
            onClick={() =>
              void run(
                () =>
                  apiPatch<AdminSupportThread>("/api/admin/support", {
                    ticketId: id,
                    status: closed ? "open" : "closed",
                  }),
                "admin.support.error",
              )
            }
          >
            {t(closed ? "admin.support.reopen" : "admin.support.close")}
          </button>
        </>
      )}
    </SettingsPage>
  );
}
