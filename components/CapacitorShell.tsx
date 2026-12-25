"use client";

import { useEffect } from "react";
import { clearStoredNativeToken } from "@/lib/push/native-token-store";
import { onNativeToken, refreshNativePush } from "@/lib/push/native-client";
import { checkDeviceIntegrity } from "@/lib/native/device-integrity";
import { navigateAppUrl } from "@/lib/native/deep-links";
import {
  clearNativeAppRoot,
  getNativePlatform,
  markNativeAppRoot,
} from "@/lib/native/platform";
import { bindInAppNavigation } from "@/lib/native/in-app-navigation";
import { consumeAppBack } from "@/lib/native/app-back-stack";
import { useAppBackStack } from "@/hooks/useAppBackStack";
import {
  bindKeyboardInset,
  type KeyboardEventSource,
} from "@/lib/native/keyboard-inset";
import { bindKeyboardReveal } from "@/lib/native/keyboard-reveal";
import { bindPressHaptics } from "@/lib/native/press-haptics";

function statusBarStyleForTheme(): "DARK" | "LIGHT" {
  if (typeof document === "undefined") return "DARK";
  return document.documentElement.getAttribute("data-theme") === "light"
    ? "LIGHT"
    : "DARK";
}

/** Same as FOREGROUND_SYNC_INTERVAL_MS in lib/native/health-steps (kept out of the eager bundle). */
const FOREGROUND_STEP_SYNC_MS = 15 * 60 * 1000;

/**
 * Capacitor native shell: status bar, splash, keyboard, push, deep links.
 * No-op in the browser — web development is unchanged.
 */
export function CapacitorShell() {
  useAppBackStack();

  useEffect(() => {
    const releasePressHaptics = bindPressHaptics();
    // Steps: launch, return to foreground, and every 15 minutes while open (2a).
    const syncSteps = () =>
      void import("@/lib/native/health-steps").then((mod) =>
        mod.syncNativeHealthSteps().catch(() => undefined),
      );
    syncSteps();
    let stepTimer: ReturnType<typeof setInterval> | undefined;
    const startStepTimer = () => {
      if (stepTimer) clearInterval(stepTimer);
      stepTimer = setInterval(syncSteps, FOREGROUND_STEP_SYNC_MS);
    };
    const stopStepTimer = () => {
      if (stepTimer) clearInterval(stepTimer);
      stepTimer = undefined;
    };
    startStepTimer();
    let removeListeners: (() => void) | undefined;

    void (async () => {
      try {
        const { Capacitor } = await import("@capacitor/core");
        if (!Capacitor.isNativePlatform()) return;

        const platform = await getNativePlatform();
        markNativeAppRoot(platform);
        const unbindNavigation = bindInAppNavigation();

        const [
          { StatusBar, Style },
          { SplashScreen },
          { PushNotifications },
          { App },
          { Keyboard, KeyboardResize },
        ] = await Promise.all([
          import("@capacitor/status-bar"),
          import("@capacitor/splash-screen"),
          import("@capacitor/push-notifications"),
          import("@capacitor/app"),
          import("@capacitor/keyboard"),
        ]);

        const applyStatusBar = async () => {
          const light = statusBarStyleForTheme() === "LIGHT";
          await StatusBar.setStyle({
            style: light ? Style.Light : Style.Dark,
          }).catch(() => {});
          if (platform === "android") {
            await StatusBar.setBackgroundColor({
              color: light ? "#f5f5f5" : "#0a0a0a",
            }).catch(() => {});
          }
        };

        await applyStatusBar();
        await StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});

        await SplashScreen.hide().catch(() => {});

        // iOS: shrink the WebView with the keyboard. None leaves the composer
        // under the keyboard whenever the inset listener misses a frame.
        // Android keeps None (adjustNothing) and uses the manual inset.
        await Keyboard.setResizeMode({
          mode: platform === "ios" ? KeyboardResize.Native : KeyboardResize.None,
        }).catch(() => {});

        const releaseKeyboardInset = bindKeyboardInset(
          async () => Keyboard as unknown as KeyboardEventSource,
        );
        const releaseKeyboardReveal = bindKeyboardReveal();

        void checkDeviceIntegrity().then((integrity) => {
          if (integrity.compromised) {
            console.warn(
              "[security] device integrity flagged:",
              integrity.reasons.join(", "),
            );
          }
        });

        const themeObserver = new MutationObserver(() => {
          void applyStatusBar();
        });
        themeObserver.observe(document.documentElement, {
          attributes: true,
          attributeFilter: ["data-theme"],
        });

        const regHandle = await PushNotifications.addListener(
          "registration",
          (ev) => {
            if (ev.value) void onNativeToken(ev.value, platform === "ios" ? "ios" : "android");
          },
        );

        const regErrHandle = await PushNotifications.addListener(
          "registrationError",
          () => {
            clearStoredNativeToken();
          },
        );

        const actionHandle = await PushNotifications.addListener(
          "pushNotificationActionPerformed",
          (action) => {
            const url =
              (action.notification.data?.url as string | undefined) ??
              "/welcome";
            navigateAppUrl(url);
          },
        );

        void refreshNativePush().catch(() => {});

        const appUrlHandle = await App.addListener("appUrlOpen", (event) => {
          if (event.url) navigateAppUrl(event.url);
        });

        const backHandle =
          platform === "android"
            ? await App.addListener("backButton", () => {
                const action = consumeAppBack();
                if (action === "overlay") return;
                if (action === "back") {
                  window.history.back();
                  return;
                }
                void App.minimizeApp();
              })
            : undefined;

        const appStateHandle = await App.addListener(
          "appStateChange",
          (state) => {
            if (!state.isActive) {
              stopStepTimer();
              return;
            }
            syncSteps();
            startStepTimer();
          },
        );

        removeListeners = () => {
          unbindNavigation();
          themeObserver.disconnect();
          releaseKeyboardReveal();
          releaseKeyboardInset();
          void regHandle.remove();
          void regErrHandle.remove();
          void actionHandle.remove();
          void appUrlHandle.remove();
          void appStateHandle.remove();
          void backHandle?.remove();
          clearNativeAppRoot();
        };
      } catch {
        // Capacitor plugins unavailable — browser build
      }
    })();

    return () => {
      releasePressHaptics();
      stopStepTimer();
      removeListeners?.();
    };
  }, []);

  return null;
}
