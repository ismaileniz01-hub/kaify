"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from "react";
import { OtpDigitInput } from "@/components/auth/OtpDigitInput";
import { useKai, useKaiReady } from "@/components/kai-stage/KaiStage";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";
import {
  executeInvisibleRecaptcha,
  InvisibleRecaptcha,
  useInvisibleRecaptchaRef,
} from "@/components/security/InvisibleRecaptcha";
import {
  isCompleteOtp,
  isOtpResendCooldown,
  sendEmailLoginCode,
  signInWithEmailPassword,
  verifyEmailLoginCode,
} from "@/lib/auth/email-otp";
import { PENDING_OTP_EMAIL_KEY } from "@/lib/auth/logout";
import { needsMfaStepAfterSignIn } from "@/lib/auth/mfa";
import {
  hasCanceledPlan,
  hasPaidPlan,
  isPurchasePath,
  RENEW_PATH,
  resolvePostAuthRedirect,
} from "@/lib/auth/post-auth-redirect";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { apiErrorMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { isNativePlatform } from "@/lib/native/platform";
import { clearPendingReferral, getPendingReferral, REFERRAL_APPLIED_EVENT } from "@/lib/referral";
import { apiPost } from "@/lib/api/client";
import { useSession } from "@/lib/session-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";

const RESEND_COOLDOWN_SEC = 60;
export const KAIFY_SIGNUP_URL = "/signup";

type Step = "email" | "code" | "noAccount" | "expired";

const Arrow = () => (
  <svg className="arrow" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </svg>
);
const Ext = () => (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    <path d="M7 17 17 7M8 7h9v9" />
  </svg>
);

const validEmail = (v: string) => otpSendSchema.safeParse({ email: v.trim() }).success;

/**
 * Sign-in card for the Kai login stage (web). Email code first; the server
 * answers ACCOUNT_NOT_FOUND for addresses without an account, so no code is
 * sent for nothing. A member who canceled sees the expiry step,
 * unless they came here from pricing to renew.
 */
export function KaiEmailLogin({
  redirectTo = "/welcome",
  initialStep = "email",
}: {
  redirectTo?: string;
  initialStep?: Step;
}) {
  const { lang, t } = useLang();
  const kai = useKai();
  const router = useRouter();
  const { refreshSession, signOut } = useSession();
  const uid = useId();
  const safeRedirect = sanitizeAuthRedirect(redirectTo);
  const signupUrl = isPurchasePath(safeRedirect)
    ? `${KAIFY_SIGNUP_URL}?next=${encodeURIComponent(safeRedirect)}`
    : KAIFY_SIGNUP_URL;
  const captchaRef = useInvisibleRecaptchaRef();
  useScrollFocusedInputIntoView();

  const [step, setStep] = useState<Step>(initialStep);
  const [email, setEmail] = useState("");
  const [usePassword, setUsePassword] = useState(false);
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState<"check" | "send" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const wasValid = useRef(false);
  const cardRef = useRef<HTMLDivElement>(null);

  // Google's script keeps a slow phone busy for most of a second. It loads
  // when the visitor touches the card, or once Kai has settled in.
  const kaiReady = useKaiReady();
  const [captchaOn, setCaptchaOn] = useState(false);
  useEffect(() => {
    if (captchaOn) return;
    const on = () => setCaptchaOn(true);
    const card = cardRef.current?.closest(".card");
    const events = ["focusin", "pointerdown", "keydown"] as const;
    events.forEach((ev) => card?.addEventListener(ev, on));
    const timer = kaiReady ? setTimeout(on, 3500) : undefined;
    return () => {
      events.forEach((ev) => card?.removeEventListener(ev, on));
      clearTimeout(timer);
    };
  }, [captchaOn, kaiReady]);

  useEffect(() => {
    if (error) errorRef.current?.focus();
  }, [error]);

  useEffect(() => {
    const pending = sessionStorage.getItem(PENDING_OTP_EMAIL_KEY);
    if (pending?.includes("@") && initialStep === "email") {
      setEmail(pending);
      setStep("code");
    }
  }, [initialStep]);

  useEffect(() => {
    if (initialStep === "expired") kai.react("expired");
  }, [initialStep, kai]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  const fail = useCallback(
    (message: string, wrong = true) => {
      setError(message);
      const el = cardRef.current?.closest<HTMLElement>(".card");
      if (el) {
        el.classList.remove("shake");
        void el.offsetWidth;
        el.classList.add("shake");
      }
      if (wrong) kai.react("wrong");
    },
    [kai],
  );

  const sendCode = useCallback(async () => {
    const trimmed = email.trim().toLowerCase();
    setBusy("check");
    setError(null);
    kai.react("checking");
    void hapticSelection();
    try {
      const native = await isNativePlatform();
      const recaptchaToken = native ? undefined : await executeInvisibleRecaptcha(captchaRef);
      const result = await sendEmailLoginCode(trimmed, recaptchaToken, lang === "tr" ? "tr" : "en", "login");
      if (!result.ok && result.code === "ACCOUNT_NOT_FOUND") {
        setEmail(trimmed);
        setStep("noAccount");
        kai.react("noAccount");
        return;
      }
      if (!result.ok && !isOtpResendCooldown(result)) {
        fail(apiErrorMessage(result.code, t));
        return;
      }
      setEmail(trimmed);
      setCode("");
      sessionStorage.setItem(PENDING_OTP_EMAIL_KEY, trimmed);
      kai.react("codeSent");
      setStep("code");
      setResendIn((!result.ok && result.retryAfterSeconds) || RESEND_COOLDOWN_SEC);
    } catch {
      fail(t("login.error.failed"));
    } finally {
      setBusy(null);
    }
  }, [captchaRef, email, fail, lang, t, kai]);

  const applyPendingReferral = useCallback(async () => {
    const pending = getPendingReferral();
    if (!pending) return;
    try {
      await apiPost("/api/referral", { code: pending });
      clearPendingReferral();
      window.dispatchEvent(new Event(REFERRAL_APPLIED_EVENT));
    } catch {
      // ReferralApplySync retries on the next navigation.
    }
  }, []);

  const afterAuth = useCallback(async () => {
    sessionStorage.removeItem(PENDING_OTP_EMAIL_KEY);
    if (await needsMfaStepAfterSignIn(tryCreateBrowserSupabaseClient())) {
      router.replace(`/login/mfa?next=${encodeURIComponent(safeRedirect)}`);
      return;
    }
    await applyPendingReferral();
    const me = await fetchWebCheckoutProfile();
    const native = await isNativePlatform();
    if (!native && !hasPaidPlan(me) && hasCanceledPlan(me) && !isPurchasePath(safeRedirect)) {
      setStep("expired");
      kai.react("expired");
      return;
    }
    kai.react("success");
    window.setTimeout(() => router.replace(resolvePostAuthRedirect(me, safeRedirect, { native })), 900);
  }, [applyPendingReferral, kai, router, safeRedirect]);

  const verify = useCallback(
    async (token = code) => {
      if (!isCompleteOtp(token) || busy) return;
      setBusy("verify");
      setError(null);
      try {
        const result = await verifyEmailLoginCode(email, token);
        if (!result.ok) {
          fail(t("login.error.otp_invalid"));
          setCode("");
          return;
        }
        await refreshSession();
        await afterAuth();
      } catch {
        fail(t("login.error.otp_invalid"));
      } finally {
        setBusy(null);
      }
    },
    [afterAuth, busy, code, email, fail, refreshSession, t],
  );

  const signInWithPassword = async () => {
    setBusy("verify");
    setError(null);
    try {
      const result = await signInWithEmailPassword(email.trim().toLowerCase(), password);
      if (!result.ok) {
        fail(t("login.error.password_invalid"));
        return;
      }
      await refreshSession();
      await afterAuth();
    } catch {
      fail(t("login.error.password_invalid"));
    } finally {
      setBusy(null);
    }
  };

  const onEmailSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    if (!validEmail(email)) {
      fail(t("errors.VALIDATION_ERROR"), false);
      kai.react("emailInvalid");
      return;
    }
    if (usePassword) {
      if (password.length < 8) {
        fail(t("login.error.password_invalid"));
        return;
      }
      void signInWithPassword();
      return;
    }
    void sendCode();
  };

  const backToEmail = () => {
    sessionStorage.removeItem(PENDING_OTP_EMAIL_KEY);
    setStep("email");
    setCode("");
    setError(null);
  };

  const errorBox = error && (
    <p ref={errorRef} id={`${uid}-err`} role="alert" tabIndex={-1} className="hint on">
      {error}
    </p>
  );

  if (step === "noAccount" || step === "expired") {
    const expired = step === "expired";
    const name = email.split("@")[0] ?? "";
    return (
      <div ref={cardRef} className="step notice">
        <div className="k warn">{t(expired ? "login.kai.expired_kicker" : "login.kai.no_account_kicker")}</div>
        <h2>{expired ? t("login.kai.expired_title") : t("login.kai.no_account_title")}</h2>
        <p>
          {expired
            ? t("login.kai.expired_body")
            : t("login.kai.no_account_body", { email: email || name })}
        </p>
        {expired ? (
          <Link className="cta" href={RENEW_PATH}>
            {t("login.kai.renew")} <Arrow />
          </Link>
        ) : (
          <a className="cta" href={signupUrl} onClick={() => kai.react("signup")}>
            {t("login.mode.signup")} <Ext />
          </a>
        )}
        <div className="alt">
          <button
            type="button"
            className="link"
            onClick={() => {
              if (expired) void signOut();
              setEmail("");
              backToEmail();
            }}
          >
            {expired ? t("login.kai.other_account") : t("login.kai.try_other")}
          </button>
        </div>
      </div>
    );
  }

  if (step === "code") {
    return (
      <div ref={cardRef} className="step">
        <button type="button" className="backbtn" onClick={backToEmail}>
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden className="rtl:rotate-180">
            <path d="M15 6l-6 6 6 6" />
          </svg>
          {t("login.otp.change_email")}
        </button>
        <div className="title">
          <h2>{t("login.otp.title")}</h2>
          <p>{t("login.kai.code_sent_to", { email })}</p>
        </div>
        <form
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void verify();
          }}
        >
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
              onChange={(v) => {
                setCode(v);
                setError(null);
              }}
              onComplete={(v) => void verify(v)}
              disabled={busy !== null}
              autoFocus
            />
          </div>
          {errorBox}
          <button type="submit" className="cta" disabled={busy !== null || !isCompleteOtp(code)}>
            {busy === "verify" ? <span className="spin" aria-hidden /> : null}
            {busy === "verify" ? t("login.otp.verifying") : t("login.otp.verify")}
            {busy !== "verify" && <Arrow />}
          </button>
        </form>
        <div className="resend">
          {resendIn > 0 ? (
            t("login.otp.resend_wait", { seconds: String(resendIn) })
          ) : (
            <button type="button" onClick={() => void sendCode()} disabled={busy !== null}>
              {t("login.otp.resend")}
            </button>
          )}
        </div>
        <InvisibleRecaptcha captchaRef={captchaRef} defer={!captchaOn} />
      </div>
    );
  }

  const emailOk = validEmail(email);
  return (
    <div ref={cardRef} className="step">
      <div className="title">
        <h2>{t("login.kai.title")}</h2>
        <p>{t("login.kai.subtitle")}</p>
      </div>
      <form noValidate onSubmit={onEmailSubmit}>
        <div className={`f${emailOk ? " valid" : ""}${error && !usePassword ? " err" : ""}`}>
          <input
            id={`${uid}-email`}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder=" "
            value={email}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${uid}-err` : undefined}
            onFocus={(e) => {
              kai.react("emailFocus");
              const r = e.currentTarget.getBoundingClientRect();
              kai.lookAtPoint(r.left + 40, r.top + 30);
              if (!email) kai.speak(t("login.kai.type_email"));
            }}
            onChange={(e) => {
              const next = e.target.value;
              setEmail(next);
              setError(null);
              kai.typed();
              const r = e.currentTarget.getBoundingClientRect();
              kai.lookAtPoint(r.left + 16 + Math.min(next.length * 8.5, r.width - 60), r.top + 30);
              const ok = validEmail(next);
              if (ok && !wasValid.current) kai.react("emailValid");
              wasValid.current = ok;
            }}
          />
          <label htmlFor={`${uid}-email`}>{t("login.email_placeholder")}</label>
          <svg className="ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <circle cx="12" cy="12" r="10" strokeWidth="1.6" opacity=".35" />
            <path d="m7.5 12.5 3 3 6-7" />
          </svg>
        </div>
        {usePassword && (
          <div className={`f${error ? " err" : ""}`} style={{ marginTop: 10 }}>
            <input
              id={`${uid}-pw`}
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder=" "
              value={password}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? `${uid}-err` : undefined}
              onFocus={() => kai.react(showPassword ? "emailFocus" : "secretFocus")}
              onBlur={() => kai.react("secretBlur")}
              onChange={(e) => {
                setPassword(e.target.value);
                setError(null);
                kai.typed();
              }}
            />
            <label htmlFor={`${uid}-pw`}>{t("login.password.placeholder")}</label>
            <button
              type="button"
              className="eye"
              aria-pressed={showPassword}
              aria-label={showPassword ? t("login.kai.hide_password") : t("login.kai.show_password")}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setShowPassword((s) => !s)}
            >
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                {showPassword ? (
                  <path d="M3 3l18 18M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6A17 17 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 4.4-1" />
                ) : (
                  <>
                    <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
                    <circle cx="12" cy="12" r="3" />
                  </>
                )}
              </svg>
            </button>
          </div>
        )}
        {errorBox ?? <p className="hint" aria-hidden />}
        <button type="submit" className="cta" disabled={busy !== null}>
          {busy ? <span className="spin" aria-hidden /> : null}
          {busy === "check"
            ? t("login.kai.checking_btn")
            : busy
              ? t("login.otp.loading")
              : usePassword
                ? t("login.password.submit")
                : t("login.otp.submit")}
          {!busy && <Arrow />}
        </button>
      </form>
      <div className="alt">
        <button
          type="button"
          className="link"
          onClick={() => {
            setUsePassword((v) => !v);
            setError(null);
          }}
        >
          {usePassword ? t("login.kai.use_code") : t("login.kai.use_password")}
        </button>
      </div>
      <div className="join">
        <span>{t("login.kai.no_account_q")}</span>
        <a href={signupUrl} onClick={() => kai.react("signup")}>
          {t("login.mode.signup")} <Ext />
        </a>
      </div>
      <InvisibleRecaptcha captchaRef={captchaRef} defer={!captchaOn} />
    </div>
  );
}
