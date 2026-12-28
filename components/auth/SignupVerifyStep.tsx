"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { OtpDigitInput } from "@/components/auth/OtpDigitInput";
import { ArrowIcon } from "@/components/kai-stage/icons";
import { useKai } from "@/components/kai-stage/KaiStage";
import { calmCard, shakeCard } from "@/components/kai-stage/shake";
import {
  executeInvisibleRecaptcha,
  InvisibleRecaptcha,
  useInvisibleRecaptchaRef,
} from "@/components/security/InvisibleRecaptcha";
import { isCompleteOtp, sendEmailLoginCode, verifyEmailLoginCode } from "@/lib/auth/email-otp";
import { maskEmail } from "@/lib/auth/mask-email";
import { apiErrorMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";

type Props = {
  email: string;
  onVerified: () => void | Promise<void>;
  /** Return to the email step (keeps the profile answers). */
  onChangeEmail: () => void;
};

/** Apple "Hide My Email" addresses forward mail through Apple's relay. */
export function isApplePrivateRelay(email: string): boolean {
  return email.trim().toLowerCase().endsWith("@privaterelay.appleid.com");
}

export function SignupVerifyStep({ email, onVerified, onChangeEmail }: Props) {
  const { lang, t } = useLang();
  const kai = useKai();
  const errorId = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [code, setCode] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // The wizard sent the code just before opening this step.
  const [resendIn, setResendIn] = useState(60);
  const captchaRef = useInvisibleRecaptchaRef();

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const fail = useCallback(
    (message: string) => {
      setError(message);
      shakeCard(formRef.current);
      kai.react("wrong");
    },
    [kai],
  );

  const resend = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const recaptchaToken = await executeInvisibleRecaptcha(captchaRef);
      const result = await sendEmailLoginCode(email, recaptchaToken, lang === "tr" ? "tr" : "en");
      if (!result.ok) {
        fail(apiErrorMessage(result.code, t));
        if (result.retryAfterSeconds) setResendIn(result.retryAfterSeconds);
        return;
      }
      setCode("");
      setResendIn(60);
      kai.react("codeSent");
    } finally {
      setLoading(false);
    }
  }, [captchaRef, email, fail, kai, lang, t]);

  const verify = useCallback(
    async (token = code) => {
      if (!isCompleteOtp(token)) return;
      setLoading(true);
      setError(null);
      try {
        const result = await verifyEmailLoginCode(email, token);
        if (!result.ok) {
          fail(t("login.error.otp_invalid"));
          setCode("");
          return;
        }
        await onVerified();
      } catch {
        fail(t("login.error.otp_invalid"));
      } finally {
        setLoading(false);
      }
    },
    [code, email, fail, onVerified, t],
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        void verify();
      }}
    >
      <p className="su-sent">
        <span dir="ltr">{maskEmail(email)}</span>
        <button type="button" className="link" onClick={onChangeEmail}>
          {t("signup.verify.change_email")}
        </button>
      </p>
      {isApplePrivateRelay(email) && (
        <p className="su-note su-note--box">{t("signup.verify.apple_relay_hint")}</p>
      )}

      <div
        className="kotp"
        onFocus={() => kai.react("secretFocus")}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget as Node | null)) kai.react("secretBlur");
        }}
        onInput={() => kai.typed()}
      >
        <OtpDigitInput
          value={code}
          onChange={(value) => {
            setCode(value);
            if (!value) return;
            setError(null);
            calmCard(formRef.current);
          }}
          onComplete={(value) => void verify(value)}
          disabled={loading}
          autoFocus
        />
      </div>

      <p id={errorId} role="alert" className={error ? "su-error" : "sr"}>
        {error}
      </p>

      <button
        type="submit"
        className="cta"
        disabled={loading || !isCompleteOtp(code)}
        data-keyboard-cta
      >
        {loading && <span className="spin" aria-hidden />}
        {loading ? t("login.otp.verifying") : t("signup.verify.submit")}
        {!loading && <ArrowIcon />}
      </button>

      <div className="resend">
        {resendIn > 0 ? (
          t("login.otp.resend_wait", { seconds: String(resendIn) })
        ) : (
          <button type="button" onClick={() => void resend()} disabled={loading}>
            {t("login.otp.resend")}
          </button>
        )}
      </div>
      <p className="su-note su-note--mid">{t("login.otp.expires_hint")}</p>
      <InvisibleRecaptcha captchaRef={captchaRef} />
    </form>
  );
}
