"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { apiDelete, ApiClientError } from "@/lib/api/client";
import { isDeleteConfirmed } from "@/lib/delete-confirmation";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { SettingsRow } from "./SettingsKit";
import { looksLikeNativeWebView } from "@/lib/native/sign-out-native";
import {
  StepUpChallenge,
  isStepUpRequiredError,
} from "@/components/auth/StepUpChallenge";

export function DeleteAccountSection() {
  const { t } = useLang();
  const router = useRouter();
  const { signOut } = useSession();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsStepUp, setNeedsStepUp] = useState(false);

  const deleteAccount = async () => {
    if (!isDeleteConfirmed(confirm) || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiDelete<{ deleted: boolean }>("/api/profile", {
        confirm: "DELETE",
        reason: reason.trim(),
      });
      await signOut();
      if (!looksLikeNativeWebView()) router.replace("/login");
    } catch (err) {
      if (isStepUpRequiredError(err)) {
        setNeedsStepUp(true);
        setError(null);
      } else if (
        err instanceof ApiClientError &&
        (err.code === "SERVICE_UNAVAILABLE" || err.code === "CONFLICT")
      ) {
        setError(t("settings.delete.billing_error"));
      } else {
        setError(t("settings.delete.error"));
      }
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <SettingsRow
        danger
        icon={Trash2}
        label={t("settings.delete.action")}
        hint={t("settings.delete.hint")}
        onClick={() => setOpen(true)}
      />
    );
  }

  if (needsStepUp) {
    return (
      <div className="st-inset">
        <StepUpChallenge
          onCancel={() => setNeedsStepUp(false)}
          onVerified={() => {
            setNeedsStepUp(false);
            void deleteAccount();
          }}
        />
      </div>
    );
  }

  return (
    <div className="st-inset space-y-3 ink-enter" data-keyboard-scope>
      <p className="st-label">{t("settings.delete.title")}</p>
      <p className="ink-meta">{t("settings.delete.retention")}</p>
      <label className="block">
        <span className="ink-meta">{t("settings.delete.reason_label")}</span>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          rows={3}
          className="st-input mt-1 w-full px-3 py-2"
          placeholder={t("settings.delete.reason_placeholder")}
        />
      </label>
      <label className="block">
        <span className="ink-meta">{t("settings.delete.confirm_label")}</span>
        <input
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          className="st-input mt-1 w-full px-3 py-2 font-mono"
          placeholder="DELETE"
          autoCapitalize="characters"
          autoComplete="off"
          autoCorrect="off"
          spellCheck={false}
        />
      </label>
      {error && <p role="alert" className="text-xs text-[var(--bad)]">{error}</p>}
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => setOpen(false)}
          className="ink-button flex-1"
        >
          {t("common.cancel")}
        </button>
        <button
          type="button"
          data-keyboard-cta
          disabled={!isDeleteConfirmed(confirm) || busy}
          onClick={() => void deleteAccount()}
          className="ink-button st-button--bad flex-1"
        >
          {busy ? t("common.loading") : t("settings.delete.submit")}
        </button>
      </div>
    </div>
  );
}
