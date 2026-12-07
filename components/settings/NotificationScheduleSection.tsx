"use client";

import { useEffect, useState } from "react";
import { Bell } from "lucide-react";
import { apiGet, apiPatch } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import type { UserSettingsDTO } from "@/lib/services/settings.service";

const CAPS = [2, 4, 8, 12, 24];

export function NotificationScheduleSection() {
  const { t } = useLang();
  const [cap, setCap] = useState(8);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void apiGet<UserSettingsDTO>("/api/settings")
      .then((settings) => {
        setCap(settings.dailyPushCap);
      })
      .catch(() => undefined);
  }, []);

  const persist = async (patch: Partial<UserSettingsDTO>) => {
    setBusy(true);
    try {
      const next = await apiPatch<UserSettingsDTO>("/api/settings", patch);
      setCap(next.dailyPushCap);
    } catch {
      // Keep last known values; save error is shown by the parent settings page.
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="st-section">
      <h2 className="ink-label st-group-title">
        {t("settings.daily_push_cap")}
      </h2>
      <div className="ink-panel st-card space-y-3">
        <div className="flex items-start gap-3">
          <div className="st-icon">
            <Bell className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="st-label">{t("settings.daily_push_cap")}</p>
            <p className="ink-meta">{t("settings.daily_push_cap.desc")}</p>
          </div>
        </div>
        <label className="block">
          <select
            disabled={busy}
            aria-label={t("settings.daily_push_cap")}
            className="st-input w-full px-2.5 py-2"
            value={cap}
            onChange={(event) => {
              const next = Number(event.target.value);
              setCap(next);
              void persist({ dailyPushCap: next });
            }}
          >
            {CAPS.map((value) => (
              <option key={value} value={value}>
                {value}
              </option>
            ))}
          </select>
        </label>
      </div>
    </section>
  );
}
