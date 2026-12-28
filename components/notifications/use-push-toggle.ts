"use client";

import { useCallback, useEffect, useState } from "react";
import { apiDelete, apiGet, apiPost } from "@/lib/api/client";
import { CONSENT_TYPES } from "@/lib/legal/constants";
import { hapticSelection } from "@/lib/native/haptics";
import {
  ensurePushReady,
  getPushPermission,
  hasActiveSubscription,
  isPushAvailable,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push/unified";

export type PushState = "loading" | "unsupported" | "denied" | "off" | "on" | "busy";

/** Phone notifications on this device, and the consent they need. */
export function usePushToggle() {
  const [state, setState] = useState<PushState>("loading");
  const [hasConsent, setHasConsent] = useState(false);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (!(await isPushAvailable())) {
        if (active) setState("unsupported");
        return;
      }
      await ensurePushReady();
      const permission = await getPushPermission();
      const subscribed = await hasActiveSubscription();
      try {
        const status = await apiGet<{ pushNotifications: boolean }>("/api/consent");
        if (active) setHasConsent(Boolean(status.pushNotifications));
      } catch {
        // Unknown consent counts as none: the member is asked again.
      }
      if (!active) return;
      if (permission === "denied") setState("denied");
      else setState(subscribed && permission === "granted" ? "on" : "off");
    })();
    return () => {
      active = false;
    };
  }, []);

  /** Records the consent when it is missing; call it only after the member agreed. */
  const enable = useCallback(async (): Promise<boolean> => {
    void hapticSelection();
    setState("busy");
    try {
      if (!hasConsent) {
        await apiPost("/api/consent", { consentType: CONSENT_TYPES.PUSH_NOTIFICATIONS });
        setHasConsent(true);
      }
      const result = await subscribeToPush();
      setState(result.ok ? "on" : result.reason === "denied" ? "denied" : "off");
      return result.ok;
    } catch {
      setState("off");
      return false;
    }
  }, [hasConsent]);

  const disable = useCallback(async () => {
    void hapticSelection();
    setState("busy");
    await unsubscribeFromPush();
    setState("off");
  }, []);

  /** Withdraws the consent itself, for every device of the account. */
  const withdraw = useCallback(async () => {
    await apiDelete("/api/consent", { consentType: CONSENT_TYPES.PUSH_NOTIFICATIONS });
    setHasConsent(false);
    await unsubscribeFromPush().catch(() => undefined);
    setState((now) => (now === "denied" || now === "unsupported" ? now : "off"));
  }, []);

  return { state, hasConsent, enable, disable, withdraw };
}
