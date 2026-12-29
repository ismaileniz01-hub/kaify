"use client";

import { useId, useState } from "react";
import { apiPost, ApiClientError } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { errorToMessage } from "@/lib/i18n/api-error";
import { InlineAlert } from "@/components/InlineAlert";

type StepUpChallengeProps = {
  onVerified: () => void;
  onCancel?: () => void;
};

/** Email OTP challenge before delete / export when MFA is not enrolled. */
export function StepUpChallenge({ onVerified, onCancel }: StepUpChallengeProps) {
  const { t } = useLang();
  const idPrefix = useId();
  const codeId = `${idPrefix}-code`;
  const errorId = `${idPrefix}-error`;
  const [code, setCode] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sendCode = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiPost("/api/auth/step-up/send");
      setSent(true);
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? errorToMessage(err, t)
          : t("settings.step_up.send_error"),
      );
    } finally {
      setBusy(false);
    }
  };

  const verify = async () => {
    if (!code.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      await apiPost("/api/auth/step-up/verify", { token: code.trim() });
      onVerified();
    } catch (err) {
      setError(
        err instanceof ApiClientError
          ? errorToMessage(err, t)
          : t("settings.step_up.verify_error"),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="step-up" data-keyboard-scope>
      <p className="step-up__title">{t("settings.step_up.title")}</p>
      <p className="step-up__text">{t("settings.step_up.body")}</p>
      {error && (
        <div id={errorId}>
          <InlineAlert
            message={error}
            onDismiss={() => setError(null)}
            dismissLabel={t("common.dismiss")}
          />
        </div>
      )}
      {!sent ? (
        <button
          type="button"
          disabled={busy}
          onClick={() => void sendCode()}
          className="step-up__button"
        >
          {busy ? t("common.loading") : t("settings.step_up.send")}
        </button>
      ) : (
        <div className="space-y-2">
          <label htmlFor={codeId} className="block">
            <span className="step-up__label">{t("settings.step_up.code_label")}</span>
            <input
              id={codeId}
              value={code}
              onChange={(e) => setCode(e.target.value)}
              inputMode="numeric"
              autoComplete="one-time-code"
              className="step-up__code"
              placeholder="123456"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </label>
          <button
            type="button"
            data-keyboard-cta
            disabled={busy || code.trim().length < 4}
            onClick={() => void verify()}
            className="step-up__button"
          >
            {busy ? t("common.loading") : t("settings.step_up.verify")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void sendCode()}
            className="step-up__link"
          >
            {t("settings.step_up.resend")}
          </button>
        </div>
      )}
      {onCancel && (
        <button
          type="button"
          onClick={onCancel}
          className="step-up__link"
        >
          {t("common.cancel")}
        </button>
      )}
    </div>
  );
}

export function isStepUpRequiredError(err: unknown): boolean {
  return err instanceof ApiClientError && err.code === "STEP_UP_REQUIRED";
}
