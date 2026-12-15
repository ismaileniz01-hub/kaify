"use client";

import { useCallback, useEffect, useState } from "react";
import { isStepUpRequiredError } from "@/components/auth/StepUpChallenge";
import { ApiClientError, apiGet, apiPatch, apiPost } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import type { PlanId } from "@/lib/marketing/pricing-plans";
import type { PaymentDTO, SubscriptionLifecycleDTO } from "@/lib/services/billing-lifecycle.service";

export function useMembership(enabled: boolean) {
  const { t } = useLang();
  const [plan, setPlan] = useState<SubscriptionLifecycleDTO | null>(null);
  const [payments, setPayments] = useState<PaymentDTO[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** A plan change waiting for the emailed code. */
  const [stepUpFor, setStepUpFor] = useState<PlanId | null>(null);

  const load = useCallback(async () => {
    setLoadFailed(false);
    try {
      setPlan(await apiGet<SubscriptionLifecycleDTO>("/api/billing/status"));
    } catch {
      setLoadFailed(true);
    }
  }, []);

  const loadPayments = useCallback(
    () =>
      apiGet<PaymentDTO[]>("/api/billing/payments")
        .then(setPayments)
        // The list is a convenience; the portal link below it still works.
        .catch(() => setPayments(null)),
    [],
  );

  useEffect(() => {
    if (!enabled) return;
    void load();
    void loadPayments();
  }, [enabled, load, loadPayments]);

  /** Returns true when the server accepted the change. */
  const run = async (action: () => Promise<void>, onStepUp?: () => void): Promise<boolean> => {
    if (busy) return false;
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (err) {
      if (onStepUp && isStepUpRequiredError(err)) onStepUp();
      // The general "unavailable" text speaks of coaching, not of payments.
      else if (err instanceof ApiClientError && err.code === "SERVICE_UNAVAILABLE") setError(t("errors.SAVE_FAILED"));
      else setError(errorToMessage(err, t));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const setRenewal = (action: "cancel" | "resume") =>
    run(async () => {
      setPlan(await apiPost<SubscriptionLifecycleDTO>("/api/billing/subscription", { action }));
    });

  const changePlan = (planId: PlanId) =>
    run(
      async () => {
        setStepUpFor(null);
        await apiPatch("/api/billing/subscription", { planId });
      },
      () => setStepUpFor(planId),
    );

  return {
    plan,
    payments,
    loadFailed,
    busy,
    error,
    load,
    loadPayments,
    setRenewal,
    changePlan,
    stepUpFor,
    cancelStepUp: () => setStepUpFor(null),
  };
}
