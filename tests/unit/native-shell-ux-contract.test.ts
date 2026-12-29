import { globalCss } from "../helpers/css";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { componentSource } from "../helpers/source";

function source(path: string): string {
  return componentSource(path);
}

describe("native shell UX contracts", () => {
  it("does not request microphone permission at Capacitor boot", () => {
    const shell = source("components/CapacitorShell.tsx");
    const speech = source("lib/native/speech-platform.ts");
    expect(shell).not.toContain("warmUpNativeSpeechPermissions");
    expect(shell).not.toContain("SpeechRecognition");
    expect(speech).not.toContain("warmUpNativeSpeechPermissions");
    expect(speech).toContain("isNativeSpeechGranted");
    expect(source("components/chat/ChatComposer.tsx")).toContain(
      "isNativeSpeechGranted",
    );
  });

  it("uses the in-app back stack on Android", () => {
    const shell = source("components/CapacitorShell.tsx");
    expect(shell).toContain("consumeAppBack");
    expect(shell).toContain("minimizeApp");
    expect(shell).toContain('setOverlaysWebView({ overlay: true })');
  });

  it("keeps Android keyboard from resizing the WebView", () => {
    expect(source("android/app/src/main/AndroidManifest.xml")).toContain(
      'android:windowSoftInputMode="adjustNothing"',
    );
    expect(source("components/CapacitorShell.tsx")).toContain("KeyboardResize.None");
    expect(source("components/CapacitorShell.tsx")).toContain("KeyboardResize.Native");
    expect(source("components/CapacitorShell.tsx")).toContain("bindKeyboardInset");
    expect(source("components/CapacitorShell.tsx")).toContain("bindKeyboardReveal");
    expect(source("lib/native/keyboard-inset.ts")).toContain("keyboardDidShow");
  });

  it("sends native OTP with the detected locale", () => {
    const app = source("native-app/src/App.tsx");
    expect(app).toContain("otpLocaleForLang");
    expect(app).toContain("detectLangFromNavigator");
    expect(app).toContain("sendNativeEmailOtp(");
    expect(app).toContain("enterRealKaify");
    expect(app).toContain("backButton");
    expect(app).toContain("minimizeApp");
    const boot = app.slice(app.indexOf("SplashScreen.hide"), app.indexOf("kaify_install_id"));
    expect(boot).not.toContain("enterRealKaify");
    expect(boot).toContain("clearNativeAuthStorage");
    expect(boot).toContain("isLoginWithinMaxAge(readNativeLoginAt())");
    expect(boot).toContain("resumeRealKaify");
  });
});

describe("chrome haptics and 44px targets (wave B)", () => {
  it("fires selection haptics on primary chrome taps", () => {
    const files = [
      "components/navigation/BottomNav.tsx",
      "components/navigation/AppHeader.tsx",
      "app/(app)/welcome/page.tsx",
      "components/notifications/NotificationCenter.tsx",
      "components/auth/KaiEmailLogin.tsx",
      "components/auth/SignupWizard.tsx",
      "native-app/src/login/NativeLoginScreen.tsx",
      "app/(app)/settings/page.tsx",
      "app/(app)/streak/page.tsx",
      "components/StreakRoad.tsx",
      "components/welcome/home/HomeBoard.tsx",
      "components/welcome/FirstTaskChecklist.tsx",
      "components/chat/CoachStarterChips.tsx",
    ];
    for (const file of files) {
      expect(source(file), file).toContain("hapticSelection");
    }
  });

  it("keeps native login back control at 44px", () => {
    expect(source("native-app/src/styles.css")).toContain("min-height: 44px");
    expect(globalCss()).toContain(".touch-44");
  });
});

describe("wave C+D native UX remaining gaps", () => {
  it("closes custom sheets on Android back", () => {
    // K-070: these sheets now render through MotionDialog, which carries the
    // overlay marker and its own Android back listener.
    const dialog = source("components/ui/MotionDialog.tsx");
    expect(dialog).toContain('data-app-overlay="open"');
    expect(dialog).toContain("ANDROID_BACK_EVENT");
    expect(source("components/analytics/CalorieHistorySheet.tsx")).toContain("<MotionDialog");
    expect(source("components/library/ExerciseDetailSheet.tsx")).toContain("<MotionDialog");
    expect(source("components/market/DailyChestOpening.tsx")).toContain(
      'data-app-overlay="open"',
    );
    expect(source("hooks/useAndroidBackClose.ts")).toContain("ANDROID_BACK_EVENT");
  });

  it("scrolls focused inputs above the native keyboard", () => {
    expect(source("lib/native/keyboard-inset.ts")).toContain("visualViewport");
    expect(source("hooks/useScrollFocusedInputIntoView.ts")).toContain(
      "bindKeyboardReveal",
    );
    expect(source("app/(app)/settings/profile/page.tsx")).toContain(
      "useScrollFocusedInputIntoView",
    );
    expect(source("components/auth/SignupWizard.tsx")).toContain(
      "useScrollFocusedInputIntoView",
    );
    expect(source("components/auth/KaiEmailLogin.tsx")).toContain(
      "useScrollFocusedInputIntoView",
    );
    expect(source("app/(app)/settings/contact/page.tsx")).toContain(
      "useScrollFocusedInputIntoView",
    );
    expect(source("lib/native/keyboard-reveal.ts")).toContain(
      "data-keyboard-cta",
    );
  });

  it("refetches list screens on offline retry", () => {
    expect(source("app/(app)/analytics/page.tsx")).toContain("useOfflineRetry");
    expect(source("components/chat/team/use-team-chat.ts")).toContain("useOfflineRetry");
    expect(source("app/(app)/messages/page.tsx")).toContain("useOfflineRetry");
    expect(source("app/(app)/trophy-road/page.tsx")).toContain("useOfflineRetry");
    expect(source("app/(app)/leaderboard/page.tsx")).toContain("useOfflineRetry");
    expect(source("app/(app)/settings/contact/page.tsx")).toContain(
      "useOfflineRetry",
    );
    expect(source("components/library/WorkoutPlanCard.tsx")).toContain(
      "useOfflineRetry",
    );
  });

  it("does not hang account loading without a retry path", () => {
    expect(source("app/(app)/settings/profile/page.tsx")).toContain("onRetry={error?.load ? load");
    expect(source("components/settings/use-user-settings.ts")).toContain("retry: error?.load ? load");
  });

  it("reads saved theme before first paint and keeps chat delete undo", () => {
    expect(source("lib/theme-context.tsx")).toContain('localStorage.getItem("kaify-theme")');
    expect(source("components/chat/LiveChatPanel.tsx")).toContain('t("chat.delete.undo")');
  });
});

describe("wave E UX locks", () => {
  it("asks for microphone permission only after an in-app rationale", () => {
    const composer = source("components/chat/ChatComposer.tsx");
    expect(composer).toContain("speech.permission.rationale");
    expect(composer).toContain("isNativeSpeechGranted");
    expect(source("lib/use-speech-recognition.ts")).toContain(
      "SpeechRecognition.requestPermissions",
    );
  });

  it("does not persist device-detected language to localStorage", () => {
    const ctx = source("lib/lang-context.tsx");
    expect(ctx).toContain("detectLangFromNavigator");
    expect(ctx).toMatch(/if \(isSupportedLang\(stored\)\) return stored/);
    expect(ctx.match(/localStorage\.setItem\(STORAGE_KEY/g)?.length).toBe(1);
  });

  it("maps security MFA errors to product copy, not raw SDK strings", () => {
    const security = source("app/(app)/settings/security/page.tsx");
    expect(security).not.toContain("enrollError?.message");
    expect(security).not.toContain("unenrollError.message");
    expect(security).not.toContain("signOutError.message");
    const twoStep = source("components/settings/TwoStepSheet.tsx");
    expect(twoStep).toContain('t("mfa.error.enroll")');
    expect(twoStep).not.toMatch(/rror\??\.message/);
  });

  it("pads notification and country sheets for the home indicator", () => {
    expect(source("components/notifications/NotificationCenter.tsx")).toContain(
      "safe-bottom",
    );
  });
});

describe("signup legal gate (source contract)", () => {
  it("web sign-in never creates accounts: it sends sign-in codes only", () => {
    const login = source("components/auth/KaiEmailLogin.tsx");
    expect(login).toMatch(/sendEmailLoginCode\([^)]*"login"\)/);
    expect(login).not.toMatch(/sendEmailLoginCode\([^)]*"signup"/);
  });

  it("blocks the signup wizard until terms are accepted", () => {
    const wizard = source("components/auth/SignupWizard.tsx");
    expect(wizard).toContain("legalAccepted");
    expect(wizard).toContain("LegalConsentCheckbox");
    expect(wizard).toMatch(/legalAccepted/);
  });

  it("blocks native signup consents when signup mode is shown", () => {
    const native = source("native-app/src/login/NativeLoginScreen.tsx");
    expect(native).toContain("acceptedLegal");
    expect(native).toContain("acceptedAi");
    expect(native).toContain("loginOnly");
    expect(native).toContain("(!isSignup || (acceptedLegal && acceptedAi))");
  });

  it("keeps store shell free of payment CTAs", () => {
    const app = source("native-app/src/App.tsx");
    expect(app).toContain("loginOnly");
    expect(app).not.toContain("Continue to Paddle");
    expect(app).not.toContain("Browser.open");
    for (const file of ["app/(app)/settings/page.tsx", "components/settings/AccountHero.tsx"]) {
      expect(source(file)).not.toMatch(/WEB_PRICING_URL|"\/pricing"/);
    }
    expect(source("android/app/src/main/AndroidManifest.xml")).not.toContain(
      "READ_MEDIA_IMAGES",
    );
  });
});

describe("iOS native session after OTP", () => {
  it("never replaces app children with a loading page while session boots", () => {
    const chrome = source("components/navigation/AppChrome.tsx");
    expect(chrome).not.toContain("authPending");
    expect(chrome).not.toContain("a11y.loading_page");
    expect(chrome).not.toContain("bootStuck");
    expect(chrome).toContain("{children}");
  });

  it("skips supabase getSession in the native WebView session boot", () => {
    const session = source("lib/session-context.tsx");
    expect(session).toContain("hasNativeHandoffClient()");
    expect(session).toContain("readNativeEntryAccessToken");
    expect(session.indexOf("if (hasNativeHandoffClient())")).toBeLessThan(
      session.indexOf("supabase.auth.getSession()"),
    );
    const client = source("lib/api/client.ts");
    expect(client).toContain("readNativeEntryAccessToken");
    expect(client).toContain("hasNativeHandoffClient()");
    expect(client).toContain("GET_SESSION_HEADER_TIMEOUT_MS");
    expect(source("components/auth/MfaGate.tsx")).toContain("hasNativeHandoffClient()");
  });

  it("does not suspend Home behind useSearchParams on iOS WebView", () => {
    const welcome = source("app/(app)/welcome/page.tsx");
    expect(welcome).not.toContain("useSearchParams");
    expect(welcome).not.toContain("WelcomeSuspenseFallback");
    expect(welcome).not.toContain("welcome.loading");
    expect(welcome).not.toContain("isLoading && isAuthenticated");
    expect(welcome).toContain("window.location.search");
    expect(welcome).toContain("nativeHandoff");
    // Every signed-in screen: guests go to the shell, failures get a retry.
    const gate = source("components/SessionGate.tsx");
    expect(gate).toContain("returnToNativeLoginShell");
    expect(gate).toContain("sessionError");
    expect(welcome).toContain(
      "Keep ?native_handoff=1 until session authenticates",
    );
  });

  it("does not keep Home on a route-level skeleton while the page loads", () => {
    expect(
      existsSync(join(process.cwd(), "app", "(app)", "welcome", "loading.tsx")),
    ).toBe(false);
    expect(source("lib/session-context.tsx")).toContain(
      "if (!isAuthenticated || (!nativeShell && !hasHydrated)) {",
    );
    expect(source("lib/session-context.tsx")).toMatch(
      /if \(hasNativeHandoffClient\(\)\) \{\r?\n\s*void refreshSession\(\);/,
    );
    expect(source("lib/session-context.tsx")).toContain("if (!nativeShell)");
    expect(source("lib/session-context.tsx")).toContain("tryEstablishNativeCookies");
    expect(source("lib/session-context.tsx")).toContain("hydrateNativeBearerCookie");
    expect(source("lib/auth/logout.ts")).toContain("clearNativeEntryTokens");
    expect(source("lib/session-context.tsx")).toContain("returnToNativeLoginShell");
    expect(source("lib/auth/native-session-redirect.ts")).toContain(
      "NATIVE_BEARER_COOKIE",
    );
    expect(source("lib/auth/native-session-redirect.ts")).toContain(
      "nativeSessionHandoffHtml",
    );
    expect(source("lib/auth/native-session-redirect.ts")).toContain(
      "nativeWelcomeUrl",
    );
    expect(source("lib/native/native-entry-boot.ts")).toContain(
      "hydrateNativeBearerCookie",
    );
    expect(existsSync(join(process.cwd(), "app", "(app)", "messages", "loading.tsx"))).toBe(
      false,
    );
  });
});
