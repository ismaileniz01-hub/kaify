"use client";

import { ArrowUp, Loader2 } from "lucide-react";
import { useState, type CSSProperties } from "react";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import type { SupportTicketDTO } from "@/lib/services/support.service";
import { SUPPORT_TOPICS, type SupportTopic } from "@/lib/support/subject";
import { SupportMessages } from "./SupportMessages";

const MAX_MESSAGE = 4000;

/** The talk with the team: a subject at first, then messages with their times. */
export function SupportThread({
  ticket,
  index,
  onSend,
}: {
  ticket: SupportTicketDTO | null;
  index: number;
  onSend: (message: string, topic: SupportTopic | null) => Promise<boolean>;
}) {
  const { t } = useLang();
  const [message, setMessage] = useState("");
  const [topic, setTopic] = useState<SupportTopic | null>(null);
  const [busy, setBusy] = useState(false);
  const messages = ticket?.messages ?? [];
  const closed = messages.length > 0 && ticket?.status === "closed";
  const asksTopic = messages.length === 0 || closed;

  const send = async () => {
    const text = message.trim();
    if (!text || busy) return;
    void hapticSelection();
    setBusy(true);
    if (await onSend(text, asksTopic ? (topic ?? "other") : null)) {
      setMessage("");
      setTopic(null);
    }
    setBusy(false);
  };

  return (
    <section className="st-section ink-enter" style={{ "--i": index } as CSSProperties}>
      <h2 className="ink-label st-group-title">{t("support.write")}</h2>
      <div className="st-group hc-thread" data-tone="kai">
        {messages.length > 0 ? (
          <SupportMessages messages={messages} side="user" />
        ) : (
          <p className="hc-intro">{t("support.intro")}</p>
        )}

        {closed ? <p className="hc-intro">{t("support.closed")}</p> : null}

        {asksTopic ? (
          <div className="hc-topics" role="group" aria-label={t("support.topic.label")}>
            {SUPPORT_TOPICS.map((id) => (
              <button
                key={id}
                type="button"
                className="hc-topic"
                aria-pressed={topic === id}
                onClick={() => {
                  void hapticSelection();
                  setTopic(topic === id ? null : id);
                }}
              >
                {t(`support.topic.${id}`)}
              </button>
            ))}
          </div>
        ) : null}

        <div className="hc-compose" data-keyboard-scope>
          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={MAX_MESSAGE}
            rows={asksTopic ? 3 : 2}
            placeholder={t(topic === "app" ? "support.placeholder.app" : "support.placeholder")}
            aria-label={t("support.placeholder")}
            className="st-input st-input--field"
          />
          <button
            type="button"
            data-keyboard-cta
            className="hc-send"
            disabled={busy || !message.trim()}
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
    </section>
  );
}
