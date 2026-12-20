import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type FocusEvent,
  type FormEvent,
} from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Lock,
  Mail,
  ShieldCheck,
} from "lucide-react";
import { isCompleteOtp } from "@/lib/auth/otp";
import { maskEmail } from "@/lib/auth/mask-email";
import type {
  NativeOtpFailure,
  NativeOtpSendSuccess,
} from "../auth-otp";
import {
  clearResendAvailableAt,
  computeResendAvailableAt,
  loadResendAvailableAt,
  persistResendAvailableAt,
  remainingResendSeconds,
  resendButtonLabel,
} from "../otp-resend-timer";
import { NativeFitnessWallpaper } from "./NativeFitnessWallpaper";
import { NativeKaiFrame } from "./NativeKaiFrame";
import { useKai } from "@/components/kai-stage/KaiStage";
import { NativeOtpDigitInput } from "./NativeOtpDigitInput";
import { nativeLoginCopy } from "./native-login-copy";
import {
  detectLangFromNavigator,
  otpLocaleForLang,
} from "@/lib/i18n/detect-lang";
import { hapticSelection } from "@/lib/native/haptics";

export type NativeAuthMode = "login" | "signup";
export type NativeAuthStep = "email" | "code";

export type NativeLoginScreenProps = {
  mode: NativeAuthMode;
  step: NativeAuthStep;
  email: string;
  password: string;
  otp: string;
  busy: boolean;
  online: boolean;
  error: string;
  acceptedLegal: boolean;
  acceptedAi: boolean;
  /** Store shell: sign-in only; hide signup toggle (account creation is on the website). */
  loginOnly?: boolean;
  onEmailChange: (value: string) => void;
  onPasswordChange: (value: string) => void;
  onOtpChange: (value: string) => void;
  onAcceptedLegalChange: (value: boolean) => void;
  onAcceptedAiChange: (value: boolean) => void;
  onModeChange: (mode: NativeAuthMode) => void;
  onStepChange: (step: NativeAuthStep) => void;
  onSendCode: () => Promise<NativeOtpSendSuccess | NativeOtpFailure>;
  onPasswordSignIn: () => Promise<{ ok: true } | NativeOtpFailure>;
  onVerifyCode: () => Promise<{ ok: true } | NativeOtpFailure>;
  onClearError: () => void;
  onSocialSignIn: (provider: "apple" | "google") => Promise<void>;
};

/**
 * Canonical Kaify login UI for Capacitor (iOS + Android).
 * Same Kai stage as app/(app)/login (see NativeKaiFrame) — local Vite shell only.
 */
function NativeLoginForm({
  mode,
  step,
  email,
  password,
  otp,
  busy,
  online,
  error,
  acceptedLegal,
  acceptedAi,
  loginOnly = false,
  onEmailChange,
  onPasswordChange,
  onOtpChange,
  onAcceptedLegalChange,
  onAcceptedAiChange,
  onModeChange,
  onStepChange,
  onSendCode,
  onPasswordSignIn,
  onVerifyCode,
  onClearError,
  onSocialSignIn,
}: NativeLoginScreenProps) {
  const idPrefix = useId();
  const copy = nativeLoginCopy(otpLocaleForLang(detectLangFromNavigator()));
  const emailId = `${idPrefix}-email`;
  const passwordId = `${idPrefix}-password`;
  const errorId = `${idPrefix}-error`;
  const resendStatusId = `${idPrefix}-resend-status`;
  const isSignup = !loginOnly && mode === "signup";
  const [resendAvailableAt, setResendAvailableAt] = useState<number | null>(
    null,
  );
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [sendInFlight, setSendInFlight] = useState(false);
  const emailRef = useRef(email);
  emailRef.current = email;
  const kai = useKai();

  // Kai reacts to what happens in the form.
  useEffect(() => {
    if (!error) return;
    if (error === copy.accountNotFound) kai.react("noAccount");
    else if (error === copy.subscriptionEnded || error === copy.membershipRequired) kai.react("expired");
    else kai.react("wrong");
  }, [copy.accountNotFound, copy.membershipRequired, copy.subscriptionEnded, error, kai]);
  useEffect(() => {
    if (step === "code") kai.react("codeSent");
  }, [kai, step]);
  const kaiFocus = {
    onFocusCapture: (e: FocusEvent<HTMLDivElement>) => {
      const el = e.target as HTMLElement;
      if (el.closest("[data-otp-code]") || (el as HTMLInputElement).type === "password") kai.react("secretFocus");
      else if ((el as HTMLInputElement).type === "email") kai.react("emailFocus");
    },
    onBlurCapture: (e: FocusEvent<HTMLDivElement>) => {
      const el = e.target as HTMLElement;
      if (el.closest("[data-otp-code]") || (el as HTMLInputElement).type === "password") kai.react("secretBlur");
    },
    onInputCapture: () => kai.typed(),
  };

  const remaining = remainingResendSeconds(resendAvailableAt, nowTick);

  const refreshNow = useCallback(() => {
    setNowTick(Date.now());
  }, []);

  useEffect(() => {
    document.documentElement.lang = detectLangFromNavigator();
  }, []);

  // Tick from absolute timestamp — survives background by recomputing on focus.
  useEffect(() => {
    if (!resendAvailableAt || remaining <= 0) return;
    const timer = window.setTimeout(refreshNow, 250);
    return () => window.clearTimeout(timer);
  }, [resendAvailableAt, remaining, refreshNow, nowTick]);

  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === "visible") refreshNow();
    };
    window.addEventListener("focus", refreshNow);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.removeEventListener("focus", refreshNow);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refreshNow]);

  // Restore cooldown after app reopen (email-hash key in SecureStorage).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (!email.trim().includes("@")) {
        setResendAvailableAt(null);
        return;
      }
      const stored = await loadResendAvailableAt(email);
      if (cancelled) return;
      if (stored && stored > Date.now()) {
        setResendAvailableAt(stored);
        refreshNow();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [email, refreshNow]);

  async function applyResendCooldown(seconds: number) {
    const at = computeResendAvailableAt(seconds);
    setResendAvailableAt(at);
    refreshNow();
    await persistResendAvailableAt(emailRef.current, at);
  }

  async function clearCooldownForEmail(nextEmail: string) {
    setResendAvailableAt(null);
    await clearResendAvailableAt(nextEmail);
  }

  const canSend =
    email.trim().includes("@") &&
    online &&
    !busy &&
    !sendInFlight &&
    (!isSignup || (acceptedLegal && acceptedAi));

  const canPasswordSignIn =
    !isSignup &&
    email.trim().includes("@") &&
    password.length >= 8 &&
    online &&
    !busy &&
    !sendInFlight;

  async function handleSend(event?: FormEvent) {
    event?.preventDefault();
    if (!canSend || sendInFlight) return;
    if (step === "code" && remaining > 0) return;
    void hapticSelection();
    kai.react("checking");
    setSendInFlight(true);
    try {
      const result = await onSendCode();
      if (!result.ok) {
        if (
          typeof result.retryAfterSeconds === "number" &&
          result.retryAfterSeconds > 0
        ) {
          await applyResendCooldown(result.retryAfterSeconds);
        }
        return;
      }
      await applyResendCooldown(result.resendAfterSeconds);
    } finally {
      setSendInFlight(false);
    }
  }

  async function handleVerify(event?: FormEvent) {
    event?.preventDefault();
    if (!isCompleteOtp(otp) || busy || !online) return;
    void hapticSelection();
    const result = await onVerifyCode();
    if (result.ok) {
      await clearCooldownForEmail(emailRef.current);
      setResendAvailableAt(null);
    }
  }

  async function handlePasswordSignIn() {
    if (!canPasswordSignIn) return;
    void hapticSelection();
    await onPasswordSignIn();
  }

  function handleEmailChange(value: string) {
    const previous = emailRef.current;
    onEmailChange(value);
    onClearError();
    if (previous.trim().toLowerCase() !== value.trim().toLowerCase()) {
      void clearCooldownForEmail(previous);
      setResendAvailableAt(null);
      onOtpChange("");
    }
  }

  // "No account" and "subscription ended" take over the card, like on the
  // website, so the warning sits right under Kai instead of below the form.
  const notice =
    step === "email" && error === copy.accountNotFound
      ? "noAccount"
      : step === "email" && error === copy.subscriptionEnded
        ? "expired"
        : step === "email" && error === copy.membershipRequired
          ? "noPlan"
          : null;

  useEffect(() => {
    if (!notice) return;
    document
      .querySelector(".native-kai-shell")
      ?.scrollTo({ top: 0, behavior: "smooth" });
  }, [notice]);

  if (notice) {
    const signedOut = notice !== "noAccount";
    const kicker = {
      noAccount: copy.kai.noAccountKicker,
      expired: copy.kai.expiredKicker,
      noPlan: copy.kai.noPlanKicker,
    }[notice];
    const title = {
      noAccount: copy.kai.noAccountTitle,
      expired: copy.kai.expiredTitle,
      noPlan: copy.kai.noPlanTitle,
    }[notice];
    return (
      <div className="native-kai-panel" data-testid="native-login">
        <div className="step notice">
          <div className="k warn">{kicker}</div>
          <h2>{title}</h2>
          <p role="alert">{error}</p>
          <button
            type="button"
            className="cta"
            onClick={() => {
              onClearError();
              handleEmailChange("");
            }}
          >
            {signedOut ? copy.kai.otherAccount : copy.kai.tryOther}
          </button>
        </div>
      </div>
    );
  }

  if (step === "code") {
    return (
      <div className="native-kai-panel" data-testid="native-login" {...kaiFocus}>
          <div className="login-otp-panel login-otp-panel--code">
            <div className="login-otp-heading">
              <h2>{copy.checkEmail}</h2>
              <p>
                {isSignup ? copy.enterCodeSignup : copy.enterCodeLogin}
              </p>
            </div>

            <button
              type="button"
              className="login-otp-back"
              onClick={() => {
                onClearError();
                onOtpChange("");
                onStepChange("email");
              }}
            >
              <ArrowLeft className="icon-sm" aria-hidden />
              {copy.changeEmail}
            </button>

            <div className="login-otp-sent-card">
              <div className="login-otp-sent-icon">
                <CheckCircle2 className="icon-md text-emerald" aria-hidden />
              </div>
              <p className="login-otp-sent-hint">
                {copy.inboxHint}
              </p>
              <p className="login-otp-email-chip">
                <Mail className="icon-sm text-purple" aria-hidden />
                {maskEmail(email)}
              </p>
            </div>

            <div className="login-otp-code-block" data-otp-code>
              <p className="login-otp-code-label">{copy.codeLabel}</p>
              <NativeOtpDigitInput
                value={otp}
                onChange={onOtpChange}
                onComplete={() => void handleVerify()}
                disabled={busy || !online}
                autoFocus
              />
            </div>

            <button
              type="button"
              className="btn-primary-gradient"
              data-keyboard-cta
              disabled={busy || !online || !isCompleteOtp(otp)}
              onClick={() => void handleVerify()}
            >
              {busy ? copy.verifying : isSignup ? copy.createAccount : copy.signIn}
              <ArrowRight className="icon-md" aria-hidden />
            </button>

            <div className="login-otp-resend">
              <button
                type="button"
                className="link-purple"
                disabled={busy || !online || remaining > 0 || sendInFlight}
                onClick={() => void handleSend()}
                aria-describedby={resendStatusId}
                aria-label={resendButtonLabel(remaining, copy.resendCode)}
              >
                {resendButtonLabel(remaining, copy.resendCode)}
              </button>
              <span id={resendStatusId} className="sr-only" aria-live="polite">
                {remaining > 0
                  ? `Yeni kod ${remaining} saniye sonra istenebilir.`
                  : "Yeni kod istenebilir."}
              </span>
              <p className="login-otp-expires">
                <ShieldCheck className="icon-sm" aria-hidden />
                {copy.codeExpires}
              </p>
            </div>

            {error ? (
              <p id={errorId} role="alert" className="login-error">
                {error}
              </p>
            ) : null}
          </div>
      </div>
    );
  }

  return (
    <div className="native-kai-panel" data-testid="native-login" {...kaiFocus}>
        <div className="login-hero">
          <div className="login-hero-copy">
            <h1>{copy.kai.title}</h1>
            {isSignup ? (
              <p className="login-mode-line">
                {copy.haveAccount}{" "}
                <button
                  type="button"
                  className="link-purple"
                  onClick={() => {
                    onClearError();
                    onModeChange("login");
                  }}
                >
                  {copy.signIn}
                </button>
              </p>
            ) : (
              <p className="login-mode-line login-mode-line--notice">
                {copy.newUserHint}
              </p>
            )}
          </div>
        </div>

        <form
          className="login-otp-panel"
          onSubmit={(event) => void handleSend(event)}
        >
          {!isSignup ? (
            <div className="login-social">
              <button
                type="button"
                className="btn-white"
                disabled={busy || !online}
                onClick={() => void onSocialSignIn("apple")}
              >
                {copy.continueApple}
              </button>
              <button
                type="button"
                className="btn-social"
                disabled={busy || !online}
                onClick={() => void onSocialSignIn("google")}
              >
                {copy.continueGoogle}
              </button>
              <p className="login-password-or">{copy.or}</p>
            </div>
          ) : null}
          <label htmlFor={emailId} className="sr-only">
            {copy.emailPlaceholder}
          </label>
          <div className="login-field-pill">
            <Mail className="icon-sm text-purple" aria-hidden />
            <input
              id={emailId}
              type="email"
              value={email}
              onChange={(e) => handleEmailChange(e.target.value)}
              placeholder={copy.emailPlaceholder}
              autoComplete="email"
              inputMode="email"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>

          {isSignup ? (
            <div className="login-consent">
              <label className="login-check">
                <input
                  type="checkbox"
                  checked={acceptedLegal}
                  onChange={(e) => onAcceptedLegalChange(e.target.checked)}
                />
                <span>
                  {copy.acceptTermsPrefix}{" "}
                  <a
                    href="https://kaifyai.org/terms"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {copy.terms}
                  </a>{" "}
                  {copy.and}{" "}
                  <a
                    href="https://kaifyai.org/privacy"
                    target="_blank"
                    rel="noreferrer"
                  >
                    {copy.privacy}
                  </a>
                  .
                </span>
              </label>
              <label className="login-check">
                <input
                  type="checkbox"
                  checked={acceptedAi}
                  onChange={(e) => onAcceptedAiChange(e.target.checked)}
                />
                <span>{copy.aiConsent}</span>
              </label>
            </div>
          ) : (
            <p className="login-terms">
              {copy.byContinuing}{" "}
              <a
                href="https://kaifyai.org/terms"
                target="_blank"
                rel="noreferrer"
              >
                {copy.termsOfService}
              </a>{" "}
              {copy.and}{" "}
              <a
                href="https://kaifyai.org/privacy"
                target="_blank"
                rel="noreferrer"
              >
                {copy.privacy}
              </a>
            </p>
          )}

          <button
            type="submit"
            className="btn-white"
            data-keyboard-cta
            disabled={!canSend}
          >
            {busy
              ? copy.sending
              : isSignup
                ? copy.sendVerify
                : copy.sendLogin}
            <ArrowRight className="icon-md" aria-hidden />
          </button>

          {!isSignup ? (
            <>
              <p className="login-password-or">{copy.or}</p>
              <label htmlFor={passwordId} className="sr-only">
                {copy.password}
              </label>
              <div className="login-field-pill">
                <Lock className="icon-sm text-purple" aria-hidden />
                <input
                  id={passwordId}
                  type="password"
                  value={password}
                  onChange={(e) => {
                    onPasswordChange(e.target.value);
                    onClearError();
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      void handlePasswordSignIn();
                    }
                  }}
                  placeholder={copy.password}
                  autoComplete="current-password"
                  aria-invalid={error ? true : undefined}
                  aria-describedby={error ? errorId : undefined}
                />
              </div>
              <button
                type="button"
                className="btn-password"
                data-keyboard-cta
                disabled={!canPasswordSignIn}
                onClick={() => void handlePasswordSignIn()}
              >
                {busy ? copy.signingIn : copy.signInPassword}
                <ArrowRight className="icon-md" aria-hidden />
              </button>
            </>
          ) : null}

          {!isSignup && !loginOnly ? (
            <button
              type="button"
              className="link-purple login-create-toggle"
              onClick={() => {
                onClearError();
                onModeChange("signup");
              }}
            >
              {copy.createAnAccount}
            </button>
          ) : null}

          {error ? (
            <p id={errorId} role="alert" className="login-error">
              {error}
            </p>
          ) : null}
        </form>
    </div>
  );
}

/** Store-app sign-in: the Kai stage around the form. */
export function NativeLoginScreen(props: NativeLoginScreenProps) {
  return (
    <NativeKaiFrame>
      <NativeLoginForm {...props} />
    </NativeKaiFrame>
  );
}

/**
 * What a returning member sees while the WebView moves to kaifyai.org: the
 * intro's own dark backdrop and its four coach lights, already circling. The
 * real intro picks up on the same backdrop, so the launch reads as one
 * animation instead of sign-in screen, spinner, then intro.
 */
export function NativeArrivalFrame() {
  return (
    <div className="native-arrival" data-testid="native-arrival-frame" aria-hidden>
      {/* Same mark as kaifyai.org's header: the four coach dots, KAIFY, AI. */}
      <p className="native-arrival__brand">
        <svg viewBox="0 0 20 20" width="1.45em" height="1.45em" aria-hidden>
          <circle cx="10" cy="3.4" r="2.7" fill="#ff5c61" />
          <circle cx="16.6" cy="10" r="2.7" fill="#3ddc97" />
          <circle cx="10" cy="16.6" r="2.7" fill="#5aa9ff" />
          <circle cx="3.4" cy="10" r="2.7" fill="#a98bff" />
        </svg>
        <b>KAIFY</b>
        <em>AI</em>
      </p>
      <span className="native-arrival__ring">
        <i data-coach="alex" />
        <i data-coach="maya" />
        <i data-coach="leo" />
        <i data-coach="kai" />
      </span>
    </div>
  );
}

export function NativeLoginBoot() {
  const copy = nativeLoginCopy(otpLocaleForLang(detectLangFromNavigator()));
  return (
    <div className="phone-shell login-page login-boot" data-testid="native-login-boot">
      <NativeFitnessWallpaper />
      <main className="login-page-main login-boot-main">
        <div className="login-spinner" aria-hidden />
        <p>{copy.preparing}</p>
      </main>
    </div>
  );
}
