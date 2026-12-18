"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { AnalyticsConfirmationCard } from "@/components/chat/AnalyticsConfirmationCard";
import type { ChatConfirmationPayload } from "@/lib/analytics/confirmation-payload";

type OpenCard = ChatConfirmationPayload & { coachId: string };

const COACH_NAMES: Record<string, string> = {
  maya: "Maya",
  alex: "Alex",
  kai: "Kai",
  leo: "Leo",
};

/**
 * Cards from Maya and Alex the user has not answered yet (last 24h), so a
 * card that scrolled away in the chat can still be saved from Analiz.
 */
export function PendingAnalyticsTray() {
  const { t } = useLang();
  const [items, setItems] = useState<OpenCard[]>([]);

  const load = useCallback(async () => {
    try {
      const data = await apiGet<{ items: OpenCard[] }>("/api/analytics/pending");
      setItems(Array.isArray(data.items) ? data.items : []);
    } catch {
      // The tray is an extra; the board still loads without it.
      setItems([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (items.length === 0) return null;

  return (
    <section className="an-pending ink-enter" aria-labelledby="an-pending-title">
      <h2 id="an-pending-title" className="ink-label">
        {t("analytics.pending.title", { count: items.length })}
      </h2>
      <p className="ink-meta">{t("analytics.pending.subtitle")}</p>
      <ul className="mt-2 space-y-2">
        {items.map((item) => (
          <li key={item.pendingId}>
            <p className="text-[11px] text-zinc-500">{COACH_NAMES[item.coachId] ?? item.coachId}</p>
            <AnalyticsConfirmationCard
              payload={item}
              onResolved={() => {
                globalThis.setTimeout(() => {
                  setItems((prev) => prev.filter((p) => p.pendingId !== item.pendingId));
                }, 1_200);
              }}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}
