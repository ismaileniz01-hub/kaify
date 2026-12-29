"use client";

import { useCallback, useState } from "react";
import { useLang } from "@/lib/lang-context";

export function useBillingPortal() {
  const { t } = useLang();
  const [portalLoading, setPortalLoading] = useState(false);
  const [needsStepUp, setNeedsStepUp] = useState(false);
  const [portalError, setPortalError] = useState<string | null>(null);

  const openPortal = useCallback(async () => {
    if (portalLoading) return;
    setPortalLoading(true);
    setPortalError(null);
    // On demand: the pricing page uses this too, and most of its visitors have no account.
    const { apiPost, ApiClientError } = await import("@/lib/api/client");
    try {
      const { url } = await apiPost<{ url: string }>("/api/billing/portal", {});
      const { isNativePlatform } = await import("@/lib/native/platform");
      if (await isNativePlatform()) {
        // Store policy: do not open external billing CTAs from the installed app.
        setPortalError(t("myaccount.billing_on_website"));
        return;
      }
      window.location.assign(url);
    } catch (err) {
      const { isStepUpRequiredError } = await import("@/components/auth/StepUpChallenge");
      if (isStepUpRequiredError(err)) {
        setNeedsStepUp(true);
      } else if (err instanceof ApiClientError && err.code === "NOT_FOUND") {
        setPortalError(t("myaccount.portal_none"));
      } else {
        setPortalError(t("myaccount.portal_error"));
      }
    } finally {
      setPortalLoading(false);
    }
  }, [portalLoading, t]);

  return {
    openPortal,
    portalLoading,
    needsStepUp,
    setNeedsStepUp,
    portalError,
  };
}
