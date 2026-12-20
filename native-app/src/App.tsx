import { useCallback, useEffect, useRef, useState } from "react";
import { App as CapacitorApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { SplashScreen } from "@capacitor/splash-screen";
import { nativeScreenFromUrl } from "@/lib/native/deep-links";
import {
  loadProfile,
  profileHasPaidAccess,
  profilePlanCanceled,
  type NativeProfile,
} from "./api";
import {
  detectLangFromNavigator,
  otpLocaleForLang,
} from "@/lib/i18n/detect-lang";
import { sendNativeEmailOtp, signInNativeWithPassword, verifyNativeEmailOtp } from "./auth-otp";
import { beginNativeSocialSignIn, emailFromSocialReturn } from "./social-sign-in";
import { deviceLoginCopy, nativeLoginCopy } from "./login/native-login-copy";
import { NATIVE_CLIENT_VERSION } from "./client-version";
import { enterRealKaify, resumeRealKaify } from "./enter-kaify";
import {
  clearNativeAuthStorage,
  clearNativeLogin,
  readNativeLoginAt,
  recordNativeLogin,
} from "./session";
import { isLoginWithinMaxAge } from "@/lib/auth/session-max-age";
import {
  NativeArrivalFrame,
  NativeLoginScreen,
  type NativeAuthStep,
} from "./login/NativeLoginScreen";
import { useNativeKeyboardOffset } from "./login/useNativeKeyboardOffset";

/**
 * The shell is sign-in only (ADR 007 addendum, K-104). After sign-in the
 * WebView hands off to kaifyai.org; there are no local member screens.
 */
type Screen = "login" | "verify";

function nativeOs(): string {
  try {
    return Capacitor.getPlatform();
  } catch {
    return "web";
  }
}

function postNativeEvent(
  name: string,
  installId: string,
  properties: Record<string, string>,
): void {
  void fetch(`${__KAIFY_API_BASE__}/api/v1/events`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      name,
      installId,
      platform: nativeOs(),
      properties,
    }),
  }).catch(() => undefined);
}

/**
 * Decided before the first render, from synchronous storage only: a member
 * who signed in recently goes straight back to kaifyai.org. Waiting on the
 * Keychain clear first used to paint the full sign-in form for up to 1.5 s on
 * every cold start (and then a "Preparing sign-in" spinner).
 */
function shouldResumeAtBoot(): boolean {
  try {
    const signedOut = new URLSearchParams(window.location.search).get("signed_out") === "1";
    return !signedOut && navigator.onLine && isLoginWithinMaxAge(readNativeLoginAt());
  } catch {
    return false;
  }
}

/** Thrown auth failures show device-language copy, never raw exception text. */
function thrownAuthMessage(
  cause: unknown,
  fallback: "signInFailed" | "verifyFailed",
): string {
  const copy = deviceLoginCopy();
  const raw = cause instanceof Error ? cause.message : "";
  return /load failed|failed to fetch|networkerror/i.test(raw)
    ? copy.networkError
    : copy[fallback];
}

export function App() {
  useNativeKeyboardOffset();

  const [screen, setScreen] = useState<Screen>("login");
  const [authStep, setAuthStep] = useState<NativeAuthStep>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otp, setOtp] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [acceptedAi, setAcceptedAi] = useState(false);
  const [profile, setProfile] = useState<NativeProfile | null>(null);
  // Resuming members see the intro's backdrop, never the sign-in form.
  const [busy, setBusy] = useState(shouldResumeAtBoot);
  const [authBusy, setAuthBusy] = useState(false);
  const [online, setOnline] = useState(navigator.onLine);
  const [error, setError] = useState("");
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const rejectNonMember = useCallback(async (detail?: string) => {
    clearNativeLogin();
    await clearNativeAuthStorage();
    setProfile(null);
    setPassword("");
    setOtp("");
    setAuthStep("email");
    setScreen("login");
    setError(detail?.trim() || deviceLoginCopy().membershipRequired);
  }, []);

  const enterAsMember = useCallback(
    async (
      accessToken: string,
      refreshToken: string,
      handoffTicket?: string,
    ) => {
      // Pass bearer explicitly — never wait on WKWebView getSession locks.
      const nextProfile = await loadProfile(accessToken);
      if (!profileHasPaidAccess(nextProfile)) {
        // Members who canceled hear that the plan ended; they sign in again
        // once they have renewed.
        await rejectNonMember(
          profilePlanCanceled(nextProfile) ? deviceLoginCopy().subscriptionEnded : undefined,
        );
        return { ok: false as const };
      }
      setProfile(nextProfile);
      recordNativeLogin();
      const handoff = await enterRealKaify(
        accessToken,
        refreshToken,
        handoffTicket,
      );
      if (!handoff.ok) {
        clearNativeLogin();
        setError(handoff.message);
        return { ok: false as const };
      }
      return { ok: true as const };
    },
    [rejectNonMember],
  );

  useEffect(() => {
    document.documentElement.lang = detectLangFromNavigator();
  }, []);

  useEffect(() => {
    void SplashScreen.hide().catch(() => undefined);

    const onlineListener = () => setOnline(true);
    const offlineListener = () => setOnline(false);
    window.addEventListener("online", onlineListener);
    window.addEventListener("offline", offlineListener);

    void (async () => {
      try {
        const signedOut = new URLSearchParams(window.location.search).get("signed_out") === "1";
        // Sign-in is required once per SESSION_MAX_AGE_DAYS; kaifyai.org holds the
        // live tokens and sends us back with ?signed_out=1 if they are gone.
        // Resume first: the local token clear is only housekeeping (scope
        // "local"), so it runs alongside the navigation instead of before it.
        if (!signedOut && navigator.onLine && isLoginWithinMaxAge(readNativeLoginAt())) {
          setBusy(true);
          resumeRealKaify();
          void clearNativeAuthStorage().catch(() => undefined);
          return;
        }
        setBusy(false);
        await clearNativeAuthStorage();
        if (signedOut) {
          clearNativeLogin();
          window.history.replaceState(null, "", window.location.pathname);
          return;
        }
        clearNativeLogin();
      } catch {
        // Stay on login. Never keep a boot spinner.
        setBusy(false);
      }
    })();

    const installKey = "kaify_install_id";
    let installId = localStorage.getItem(installKey);
    if (!installId) {
      installId = crypto.randomUUID();
      localStorage.setItem(installKey, installId);
    }
    const os = nativeOs();
    if (!localStorage.getItem("kaify_native_first_open")) {
      localStorage.setItem("kaify_native_first_open", "1");
      postNativeEvent("native.first_opened", installId, {
        os,
        app_version: NATIVE_CLIENT_VERSION,
      });
    }
    let removeUrlListener: (() => void) | undefined;
    let removeResumeListener: (() => void) | undefined;
    let removeBackListener: (() => void) | undefined;
    void CapacitorApp.addListener("appStateChange", (state) => {
      if (state.isActive) {
        postNativeEvent("native.app_resumed", installId, { os });
      }
    }).then((handle) => {
      removeResumeListener = () => {
        void handle.remove();
      };
    }).catch(() => undefined);
    async function finishSocialReturn(raw: string) {
      const copy = nativeLoginCopy(otpLocaleForLang(detectLangFromNavigator()));
      try {
        const browser = await import("@capacitor/browser");
        await browser.Browser.close().catch(() => undefined);
      } catch {
        // The system browser may already be closed.
      }
      try {
        const address = await emailFromSocialReturn(raw);
        if (!address) {
          setError(copy.socialFailed);
          setAuthStep("email");
          setScreen("login");
          return;
        }
        setEmail(address);
        setAuthBusy(true);
        setError("");
        const result = await sendNativeEmailOtp(
          address,
          otpLocaleForLang(detectLangFromNavigator()),
        );
        if (!result.ok) {
          setError(result.message);
          setAuthStep("email");
          setScreen("login");
          return;
        }
        setAuthStep("code");
        setScreen("verify");
      } catch {
        setError(copy.socialFailed);
        setAuthStep("email");
        setScreen("login");
      } finally {
        setAuthBusy(false);
      }
    }

    void CapacitorApp.addListener("appUrlOpen", (event) => {
      const next = nativeScreenFromUrl(event.url);
      postNativeEvent("native.deep_link_received", installId, { route: next });
      postNativeEvent("native.deep_link_resolved", installId, {
        route: next,
        result: "ok",
      });
      const currentProfile = profileRef.current;
      if (next === "welcome" || next === "chat") {
        // Member pages live on kaifyai.org; reopen it when signed in.
        if (profileHasPaidAccess(currentProfile)) {
          setBusy(true);
          resumeRealKaify();
        } else {
          setScreen("login");
        }
        return;
      }
      if (next === "login" && /[?&](code|email|error)=/.test(event.url)) {
        void finishSocialReturn(event.url);
        return;
      }
      setScreen(next);
      if (next === "login") {
        setAuthStep("email");
      }
    }).then((handle) => {
      removeUrlListener = () => {
        void handle.remove();
      };
    }).catch(() => {
      // Browser/dev shells do not expose the native App plugin.
    });
    void CapacitorApp.addListener("backButton", () => {
      void CapacitorApp.minimizeApp();
    })
      .then((handle) => {
        removeBackListener = () => {
          void handle.remove();
        };
      })
      .catch(() => undefined);
    return () => {
      window.removeEventListener("online", onlineListener);
      window.removeEventListener("offline", offlineListener);
      removeUrlListener?.();
      removeResumeListener?.();
      removeBackListener?.();
    };
  }, []);

  async function startSocial(provider: "apple" | "google") {
    setAuthBusy(true);
    setError("");
    try {
      await beginNativeSocialSignIn(provider);
    } catch {
      setError(
        nativeLoginCopy(otpLocaleForLang(detectLangFromNavigator())).socialFailed,
      );
    } finally {
      setAuthBusy(false);
    }
  }

  async function sendCode() {
    setAuthBusy(true);
    setError("");
    try {
      const result = await sendNativeEmailOtp(
        email,
        otpLocaleForLang(detectLangFromNavigator()),
      );
      if (!result.ok) {
        setError(result.message);
        return result;
      }
      setAuthStep("code");
      setScreen("verify");
      return result;
    } catch {
      const message = deviceLoginCopy().sendFailed;
      setError(message);
      return { ok: false as const, message };
    } finally {
      setAuthBusy(false);
    }
  }

  async function signInWithPassword() {
    setAuthBusy(true);
    setError("");
    try {
      const result = await signInNativeWithPassword(email, password);
      if (!result.ok) {
        setError(result.message);
        return result;
      }
      setPassword("");
      await enterAsMember(
        result.accessToken,
        result.refreshToken,
        result.handoffTicket,
      );
      return result;
    } catch (cause) {
      const message = thrownAuthMessage(cause, "signInFailed");
      setError(message);
      return { ok: false as const, message };
    } finally {
      setAuthBusy(false);
    }
  }

  async function verifyCode() {
    setAuthBusy(true);
    setError("");
    try {
      const result = await verifyNativeEmailOtp(email, otp);
      if (!result.ok) {
        setError(result.message);
        return result;
      }
      await enterAsMember(
        result.accessToken,
        result.refreshToken,
        result.handoffTicket,
      );
      return result;
    } catch (cause) {
      const message = thrownAuthMessage(cause, "verifyFailed");
      setError(message);
      return { ok: false as const, message };
    } finally {
      setAuthBusy(false);
    }
  }

  if (busy) {
    return <NativeArrivalFrame />;
  }

  return (
    <NativeLoginScreen
      mode="login"
      step={screen === "verify" || authStep === "code" ? "code" : "email"}
      email={email}
      password={password}
      otp={otp}
      busy={authBusy}
      online={online}
      error={error}
      acceptedLegal={acceptedLegal}
      acceptedAi={acceptedAi}
      loginOnly
      onEmailChange={setEmail}
      onPasswordChange={setPassword}
      onOtpChange={setOtp}
      onAcceptedLegalChange={setAcceptedLegal}
      onAcceptedAiChange={setAcceptedAi}
      onModeChange={() => {
        // Native shell is sign-in only; account creation is website-only.
      }}
      onStepChange={(step) => {
        setAuthStep(step);
        if (step === "email") setScreen("login");
      }}
      onSendCode={sendCode}
      onPasswordSignIn={signInWithPassword}
      onVerifyCode={verifyCode}
      onClearError={() => setError("")}
      onSocialSignIn={startSocial}
    />
  );
}
