"use client";

import { useState } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { enrollTotp, unenrollTotp, verifyTotpEnrollment } from "@/lib/auth/mfa";
import { useLang } from "@/lib/lang-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import { copyText } from "@/lib/ui/copy-text";

type Pending = { factorId: string; qrCode: string; secret: string };

/** Turns two-step sign-in on (scan, then confirm with a code) or off. */
export function TwoStepSheet({
  open,
  factorId,
  onClose,
  onChanged,
}: {
  open: boolean;
  /** The verified factor when two-step sign-in is already on. */
  factorId: string | null;
  onClose: () => void;
  onChanged: () => void;
}) {
  const { t } = useLang();
  const [pending, setPending] = useState<Pending | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = () => {
    setPending(null);
    setCode("");
    setError(null);
    setCopied(false);
    onClose();
  };

  const run = async (work: (db: NonNullable<ReturnType<typeof tryCreateBrowserSupabaseClient>>) => Promise<void>) => {
    if (busy) return;
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) return setError(t("login.error.failed"));
    setBusy(true);
    setError(null);
    try {
      await work(supabase);
    } catch {
      setError(t("login.error.failed"));
    } finally {
      setBusy(false);
    }
  };

  const start = () =>
    run(async (supabase) => {
      const { data, error: failed } = await enrollTotp(supabase);
      if (failed || !data?.totp || !data.id) return setError(t("mfa.error.enroll"));
      setPending({ factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret });
    });

  const confirm = () =>
    run(async (supabase) => {
      if (!pending || code.length < 6) return;
      const { error: failed } = await verifyTotpEnrollment(supabase, pending.factorId, code);
      if (failed) return setError(t("mfa.error.invalid"));
      onChanged();
      close();
    });

  const turnOff = () =>
    run(async (supabase) => {
      if (!factorId) return;
      const { error: failed } = await unenrollTotp(supabase, factorId);
      if (failed) return setError(t("mfa.error.disable"));
      onChanged();
      close();
    });

  const action = factorId
    ? { label: t("mfa.disable.action"), onClick: turnOff, disabled: busy }
    : pending
      ? { label: t("mfa.enroll.confirm"), onClick: confirm, disabled: busy || code.length < 6 }
      : { label: t("mfa.enroll.start"), onClick: start, disabled: busy };

  return (
    <MotionDialog
      open={open}
      onClose={close}
      variant="sheet"
      labelledBy="two-step-title"
      panelClassName="st-sheet w-full max-w-md"
      footer={
        <div className="flex gap-2 px-5 pb-5">
          <button type="button" className="ink-button flex-1" onClick={close}>
            {t("common.cancel")}
          </button>
          <button
            type="button"
            data-keyboard-cta
            className={`ink-button flex-1 ${factorId ? "st-button--bad" : "ink-button--primary"}`}
            disabled={action.disabled}
            onClick={() => void action.onClick()}
          >
            {busy ? t("common.loading") : action.label}
          </button>
        </div>
      }
    >
      <div className="st-ask" data-keyboard-scope>
        <h2 id="two-step-title" className="ink-title st-dialog__title">
          {t("mfa.settings.short")}
        </h2>
        {factorId ? (
          <p className="ink-label">{t("mfa.disable.warning")}</p>
        ) : pending ? (
          <>
            <p className="ink-label">{t("mfa.enroll.scan")}</p>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={pending.qrCode} alt="TOTP QR" className="st-qr" />
            {/* On the phone the app cannot scan its own screen: the key can be copied. */}
            <button
              type="button"
              className="st-code st-code--key"
              onClick={() => void copyText(pending.secret).then(setCopied)}
            >
              <span>{pending.secret}</span>
              <span className="ink-meta">{copied ? t("settings.referral.copied") : t("settings.referral.copy")}</span>
            </button>
            <input
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
              placeholder={t("mfa.enroll.code_placeholder")}
              aria-label={t("mfa.enroll.code_placeholder")}
              className="st-input st-input--code"
            />
          </>
        ) : (
          <p className="ink-label">{t("mfa.settings.desc")}</p>
        )}
        {error ? <InlineAlert message={error} onDismiss={() => setError(null)} /> : null}
      </div>
    </MotionDialog>
  );
}
