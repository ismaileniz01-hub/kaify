"use client";

import { useEffect, useRef } from "react";
import { formatDate, formatTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { SupportMessageDTO } from "@/lib/services/support.service";

/** One line per day above its messages. */
function groupByDay(messages: SupportMessageDTO[]): SupportMessageDTO[][] {
  const days: SupportMessageDTO[][] = [];
  let current = "";
  for (const message of messages) {
    const day = new Date(message.createdAt).toDateString();
    if (day !== current) days.push([]);
    current = day;
    days.at(-1)!.push(message);
  }
  return days;
}

/** The messages of one talk; the side that is reading has its own on the right. */
export function SupportMessages({
  messages,
  side,
  memberName,
}: {
  messages: SupportMessageDTO[];
  side: "user" | "admin";
  memberName?: string;
}) {
  const { t, lang } = useLang();
  const list = useRef<HTMLDivElement>(null);

  // A new message scrolls the talk itself, never the page around it.
  const count = messages.length;
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [count]);

  return (
    <div ref={list} className="hc-list" role="log" aria-label={t("support.write")} tabIndex={0}>
      {groupByDay(messages).map((day) => (
        <div key={day[0]!.id} className="hc-day">
          <p className="ink-meta">
            {formatDate(day[0]!.createdAt, lang, { day: "numeric", month: "long" })}
          </p>
          {day.map((message) => {
            const mine = message.sender === side;
            return (
              <div key={message.id} className="hc-line" data-side={mine ? "user" : "team"}>
                {mine ? null : (
                  <span className="ink-meta">
                    {message.sender === "admin" ? t("support.team") : memberName}
                  </span>
                )}
                <p className="st-bubble" data-side={mine ? "user" : "team"}>
                  {message.body}
                </p>
                <time className="ink-meta" dateTime={message.createdAt}>
                  {formatTime(message.createdAt, lang)}
                </time>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
