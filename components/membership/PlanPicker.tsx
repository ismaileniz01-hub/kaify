"use client";

import { Check } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { formatCurrency, formatNumber } from "@/lib/i18n/format";
import {
  getYearlyTotal,
  PLAN_LIMITS,
  PRICING_PLANS,
  type BillingInterval,
  type PlanId,
} from "@/lib/marketing/pricing-plans";

export function planPrice(planId: PlanId, interval: BillingInterval): number {
  const plan = PRICING_PLANS.find((p) => p.id === planId)!;
  return interval === "yearly" ? getYearlyTotal(plan) : plan.priceMonthly;
}

export function PlanPicker({
  current,
  interval,
  disabled,
  onPick,
}: {
  current: PlanId | null;
  interval: BillingInterval;
  disabled: boolean;
  onPick: (planId: PlanId) => void;
}) {
  const { t, lang } = useLang();
  return (
    <ul className="mb-plans">
      {PRICING_PLANS.map((plan) => {
        const isCurrent = plan.id === current;
        const limits = PLAN_LIMITS[plan.id];
        const perks = [
          t("limit.tokens_month", {
            count: formatNumber(limits.tokens, lang, { notation: "compact", maximumFractionDigits: 1 }),
          }),
          `${t("usage.maya_photo")}: ${formatNumber(limits.meals, lang)}`,
          `${t("usage.leo_photo")}: ${formatNumber(limits.body, lang)}`,
        ];
        return (
          <li key={plan.id} className="mb-plan" data-current={isCurrent || undefined}>
            <h3>{plan.name}</h3>
            <p className="mb-price">
              <b>{formatCurrency(planPrice(plan.id, interval), lang)}</b>{" "}
              <span>{t(interval === "yearly" ? "checkout.per_year" : "checkout.per_month")}</span>
            </p>
            <ul>
              {perks.map((perk) => (
                <li key={perk}>
                  <Check className="h-4 w-4" aria-hidden />
                  {perk}
                </li>
              ))}
            </ul>
            {isCurrent ? (
              <p className="mb-current">{t("membership.current")}</p>
            ) : (
              <button
                type="button"
                className="account-btn account-btn--ghost"
                disabled={disabled}
                onClick={() => onPick(plan.id)}
              >
                {t("membership.switch", { plan: plan.name })}
              </button>
            )}
          </li>
        );
      })}
    </ul>
  );
}
