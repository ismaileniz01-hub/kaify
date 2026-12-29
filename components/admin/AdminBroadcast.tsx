"use client";

import { useState } from "react";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { SettingsField, SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { apiPost } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import { FormEnd } from "./AdminUserPage";

type BroadcastResult = { broadcastId: string; recipients: number; inserted: number };

/** One message to every member, with a question before it goes out. */
export function AdminBroadcast() {
  const { t } = useLang();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [campaign, setCampaign] = useState("");
  const [asking, setAsking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  const send = async () => {
    setBusy(true);
    setResult(null);
    try {
      const res = await apiPost<BroadcastResult>("/api/admin/notifications/broadcast", {
        title: title.trim(),
        body: body.trim(),
        ...(campaign.trim() ? { broadcastId: campaign.trim() } : {}),
      });
      setTitle("");
      setBody("");
      setResult({
        ok: true,
        text: t("admin.notifications.success", {
          inserted: res.inserted,
          recipients: res.recipients,
          id: res.broadcastId,
        }),
      });
    } catch (err) {
      setResult({ ok: false, text: errorToMessage(err, t) || t("admin.notifications.error") });
    } finally {
      setBusy(false);
      setAsking(false);
    }
  };

  return (
    <SettingsPage title={t("admin.home.broadcast")} backHref="/admin">
      <SettingsGroup tone="ember" note={t("admin.broadcast.count")}>
        <SettingsField id="broadcast-title" label={t("admin.notifications.field_title")}>
          <input
            id="broadcast-title"
            className="st-input st-input--field"
            maxLength={120}
            placeholder={t("admin.notifications.field_title_ph")}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />
        </SettingsField>
        <SettingsField id="broadcast-body" label={t("admin.notifications.field_body")}>
          <textarea
            id="broadcast-body"
            className="st-input st-input--field"
            rows={4}
            maxLength={500}
            placeholder={t("admin.notifications.field_body_ph")}
            value={body}
            onChange={(e) => setBody(e.target.value)}
          />
        </SettingsField>
        <SettingsField id="broadcast-id" label={t("admin.notifications.field_id")}>
          <input
            id="broadcast-id"
            className="st-input st-input--field"
            maxLength={64}
            placeholder={t("admin.notifications.field_id_ph")}
            value={campaign}
            onChange={(e) => setCampaign(e.target.value)}
          />
          <p className="ink-meta">{t("admin.notifications.field_id_hint")}</p>
        </SettingsField>
        <FormEnd
          result={result}
          label={t("admin.notifications.send")}
          disabled={busy || !title.trim() || !body.trim()}
          onClick={() => setAsking(true)}
        />
      </SettingsGroup>
      <ConfirmDialog
        open={asking}
        title={t("admin.home.broadcast")}
        body={t("admin.notifications.confirm", { title: title.trim() })}
        confirmLabel={t("admin.notifications.send")}
        busy={busy}
        onCancel={() => setAsking(false)}
        onConfirm={() => void send()}
      />
    </SettingsPage>
  );
}
