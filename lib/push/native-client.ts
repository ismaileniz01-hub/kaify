"use client";

/**
 * Capacitor native push registration (Android: FCM token, iPhone: APNs token).
 * Listeners are wired in CapacitorShell; this module handles subscribe/unsubscribe.
 */

import { apiDelete, apiPost } from "@/lib/api/client";
import type { SubscribeResult } from "@/lib/push/client";
import {
  clearStoredNativeToken,
  getStoredNativeToken,
  setStoredNativeToken,
  waitForNativeToken,
} from "@/lib/push/native-token-store";

export { isNativePlatform } from "@/lib/native/platform";
import { isNativePlatform } from "@/lib/native/platform";

export async function getNativePermission(): Promise<
  "granted" | "denied" | "prompt" | "unsupported"
> {
  if (!(await isNativePlatform())) return "unsupported";
  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    const status = await PushNotifications.checkPermissions();
    if (status.receive === "granted") return "granted";
    if (status.receive === "denied") return "denied";
    return "prompt";
  } catch {
    return "unsupported";
  }
}

export async function subscribeToNativePush(): Promise<SubscribeResult> {
  if (!(await isNativePlatform())) return { ok: false, reason: "unsupported" };

  try {
    const { Capacitor } = await import("@capacitor/core");
    const { PushNotifications } = await import("@capacitor/push-notifications");

    const perm = await PushNotifications.requestPermissions();
    if (perm.receive !== "granted") return { ok: false, reason: "denied" };

    await PushNotifications.register();

    const token = await waitForNativeToken();
    if (!token) return { ok: false, reason: "error" };

    const platform = Capacitor.getPlatform() === "ios" ? "ios" : "android";
    await apiPost("/api/push/native", { token, platform });
    setStoredNativeToken(token);
    return { ok: true };
  } catch {
    // Not saved on the server: do not show the switch as on.
    clearStoredNativeToken();
    return { ok: false, reason: "error" };
  }
}

/**
 * Asks the phone for its token again at every start. Apple and Google change
 * it now and then; the old one then goes silent.
 */
export async function refreshNativePush(): Promise<void> {
  if (!getStoredNativeToken() || (await getNativePermission()) !== "granted") return;
  const { PushNotifications } = await import("@capacitor/push-notifications");
  await PushNotifications.register();
}

/** The phone reported its token (first registration or a new one). */
export async function onNativeToken(token: string, platform: "ios" | "android"): Promise<void> {
  const previous = getStoredNativeToken();
  setStoredNativeToken(token);
  if (!previous || previous === token) return;
  await apiPost("/api/push/native", { token, platform }).catch(() => {});
  await apiDelete("/api/push/native", { token: previous }).catch(() => {});
}

/**
 * Before sign-out, while the session still works: the server forgets this
 * phone, so it gets no more notifications and the next account can register it.
 */
export async function releaseNativePush(): Promise<void> {
  const token = getStoredNativeToken();
  if (!token) return;
  await Promise.race([
    apiDelete("/api/push/native", { token }).catch(() => {}),
    new Promise<void>((resolve) => setTimeout(resolve, 1500)),
  ]);
}

export async function unsubscribeFromNativePush(): Promise<boolean> {
  const token = getStoredNativeToken();
  if (!token) return true;

  try {
    const { PushNotifications } = await import("@capacitor/push-notifications");
    await PushNotifications.unregister();
    await apiDelete("/api/push/native", { token }).catch(() => {});
    clearStoredNativeToken();
    return true;
  } catch {
    return false;
  }
}

export async function hasActiveNativeSubscription(): Promise<boolean> {
  if (!(await isNativePlatform())) return false;
  const perm = await getNativePermission();
  return perm === "granted" && getStoredNativeToken() !== null;
}
