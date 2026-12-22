"use client";

import { Send } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import type { SupportTicketDTO } from "@/lib/services/support.service";
import { EmptyState } from "@/components/EmptyState";
import { InlineAlert } from "@/components/InlineAlert";
import { AppHeader } from "@/components/navigation/AppHeader";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";

export default function ContactSupportPage() {
  const { t } = useLang();
  useScrollFocusedInputIntoView();
  const [ticket, setTicket] = useState<SupportTicketDTO | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(() => {
    void apiGet<SupportTicketDTO>("/api/support")
      .then(setTicket)
      .catch((err) => setError(errorToMessage(err, t) || t("support.error.load")));
  }, [t]);

  useOfflineRetry(load);

  useEffect(() => {
    load();
  }, [load]);

  const send = async () => {
    if (!message.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await apiPost<SupportTicketDTO>("/api/support", {
        message: message.trim(),
      });
      setTicket(updated);
      setMessage("");
    } catch (err) {
      setError(errorToMessage(err, t) || t("support.error.send"));
    } finally {
      setBusy(false);
    }
  };

  const retry = () => {
    setError(null);
    if (message.trim()) {
      void send();
      return;
    }
    load();
  };

  return (
    <div className="phone-shell relative flex flex-col">
      <AppHeader
        backHref="/settings"
        backLabel={t("nav.back")}
        title={t("settings.contact")}
      />

      <main className="flex flex-1 flex-col gap-3 overflow-y-auto px-4 pb-6 pt-1">
        <p className="ink-label px-1">{t("support.intro")}</p>

        <div className="ink-panel flex-1 space-y-2 p-3">
          {(ticket?.messages ?? []).map((m) => (
            <div
              key={m.id}
              className="st-bubble"
              data-side={m.sender === "user" ? "user" : "team"}
            >
              {m.body}
            </div>
          ))}
          {!ticket?.messages.length && !error && (
            <EmptyState title={t("support.empty")} className="py-6" />
          )}
        </div>

        {error && (
          <InlineAlert
            variant="error"
            message={error}
            onRetry={retry}
            onDismiss={() => setError(null)}
          />
        )}

        <div className="flex gap-2" data-keyboard-scope>
          <input
            type="text"
            aria-label={t("support.placeholder")}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") void send();
            }}
            placeholder={t("support.placeholder")}
            className="st-input min-w-0 flex-1 px-3 py-3 text-sm"
          />
          <button
            type="button"
            data-keyboard-cta
            disabled={busy || !message.trim()}
            onClick={() => void send()}
            aria-label={t("support.send")}
            className="ink-icon-button st-send h-11 w-11 shrink-0 disabled:opacity-40"
          >
            <Send className="h-4 w-4" />
          </button>
        </div>
      </main>
    </div>
  );
}
