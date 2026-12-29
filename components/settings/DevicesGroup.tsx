"use client";

import { Laptop, LogOut, MonitorSmartphone, Smartphone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet } from "@/lib/api/client";
import { formatDate } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import type { SessionDevicesDTO } from "@/lib/services/session-devices.service";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import { ConfirmDialog } from "./ConfirmDialog";
import { SettingsGroup, SettingsRow } from "./SettingsKit";
import { useSavedMark } from "./use-saved-mark";

const KIND_ICON = { phone: Smartphone, computer: Laptop, unknown: MonitorSmartphone } as const;

/** Where the account is signed in, and a way to end it elsewhere. */
export function DevicesGroup({
  index,
  onError,
}: {
  index: number;
  onError: (message: string | null) => void;
}) {
  const { t, lang } = useLang();
  const [list, setList] = useState<SessionDevicesDTO | null>(null);
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { saved, markSaved } = useSavedMark();

  const load = useCallback(() => {
    void apiGet<SessionDevicesDTO>("/api/session/devices")
      .then(setList)
      .catch(() => setList(null));
  }, []);
  useEffect(load, [load]);

  const signOutOne = async (id: string) => {
    if (busy) return;
    setBusy(id);
    onError(null);
    try {
      await apiDelete("/api/session/devices", { id });
      load();
    } catch {
      onError(t("settings.devices.error"));
    } finally {
      setBusy(null);
    }
  };

  const signOutOthers = async () => {
    setAsking(false);
    setBusy("others");
    onError(null);
    try {
      const supabase = tryCreateBrowserSupabaseClient();
      const result = await supabase?.auth.signOut({ scope: "others" });
      if (!result || result.error) {
        onError(t("settings.devices.error"));
        return;
      }
      markSaved("others");
      load();
    } catch {
      onError(t("settings.devices.error"));
    } finally {
      setBusy(null);
    }
  };

  const devices = list?.available ? list.devices : [];
  const others = devices.filter((device) => !device.current);

  return (
    <SettingsGroup title={t("settings.devices")} index={index} note={t("settings.devices.note")}>
      {devices.map((device) => (
        <SettingsRow
          key={device.id}
          icon={KIND_ICON[device.kind]}
          tone={device.current ? "maya" : "leo"}
          label={device.label ?? t("settings.devices.unknown")}
          hint={
            device.current
              ? t("settings.devices.this")
              : t("settings.devices.last_seen", { date: formatDate(device.lastSeenAt, lang, {
                    day: "numeric",
                    month: "long",
                    hour: "2-digit",
                    minute: "2-digit",
                  }) })
          }
          control={
            device.current ? undefined : (
              <button
                type="button"
                className="st-action"
                disabled={busy !== null}
                onClick={() => void signOutOne(device.id)}
              >
                {busy === device.id ? "…" : t("settings.devices.sign_out")}
              </button>
            )
          }
        />
      ))}
      {list?.available && others.length === 0 ? null : (
        <SettingsRow
          icon={LogOut}
          tone="alex"
          label={t("settings.security.sessions.revoke_others")}
          hint={list?.available ? undefined : t("settings.security.sessions.desc")}
          saved={saved === "others"}
          disabled={busy !== null}
          onClick={() => setAsking(true)}
        />
      )}
      <ConfirmDialog
        open={asking}
        title={t("settings.devices.confirm_title")}
        body={t("settings.devices.confirm_body")}
        confirmLabel={t("settings.devices.sign_out")}
        onCancel={() => setAsking(false)}
        onConfirm={() => void signOutOthers()}
      />
    </SettingsGroup>
  );
}
