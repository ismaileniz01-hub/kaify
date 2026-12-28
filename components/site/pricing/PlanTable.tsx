"use client";

import { Check, Minus } from "lucide-react";
import { PRICING_PLANS, messagesPerMonth, type PricingPlan } from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";

type Value = (plan: PricingPlan) => string | boolean;

export function PlanTable() {
  const { t, lang } = useLang();
  const n = (value: number) => value.toLocaleString(lang);

  const groups: [string, [string, Value][]][] = [
    [
      "talk",
      [
        ["messages", (plan) => n(messagesPerMonth(plan))],
        ["tokens", (plan) => t("site.price.table.tokens_value", { n: n(plan.tokensMonthly / 1_000_000) })],
        ["coaches", () => true],
        ["memory", () => true],
        ["team", (plan) => plan.id !== "essential"],
      ],
    ],
    [
      "photos",
      [
        ["meals", (plan) => t("site.price.table.meals_value", { n: n(plan.mealPhotosDaily) })],
        ["body", (plan) => t("site.price.table.body_value", { n: n(plan.bodyPhotosWeekly) })],
      ],
    ],
    [
      "tools",
      [
        ["plans", () => true],
        ["library", () => true],
        ["progress", () => true],
        ["kai", () => true],
      ],
    ],
    [
      "support",
      [
        [
          "support_row",
          (plan) => t(plan.id === "premium" ? "site.price.table.support_first" : "site.price.table.support_std"),
        ],
      ],
    ],
  ];

  return (
    <section id="compare" className="s-section s-light">
      <div className="s-wrap">
        <h2 className="s-h2 s-planTable__title" id="table-title">
          {t("site.price.table.title")}
        </h2>
        {/* K-128: a scrollable region keyboard users can focus and scroll. */}
        <div className="s-table s-table--plans" role="region" aria-labelledby="table-title" tabIndex={0}>
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <td role="cell" />
                {PRICING_PLANS.map((plan) => (
                  <th key={plan.id} role="columnheader" scope="col" data-us={plan.recommended}>
                    {t(`pricing.plan.${plan.id}.name`)}
                  </th>
                ))}
              </tr>
            </thead>
            {groups.map(([group, rows]) => (
              <tbody key={group} role="rowgroup">
                <tr role="row" className="s-table__group">
                  <th role="rowheader" scope="rowgroup">
                    {t(`site.price.table.${group}`)}
                  </th>
                  {PRICING_PLANS.map((plan) => (
                    <td key={plan.id} role="cell" data-us={plan.recommended} />
                  ))}
                </tr>
                {rows.map(([row, value]) => (
                  <tr key={row} role="row">
                    <th role="rowheader" scope="row">
                      {t(`site.price.table.${row}`)}
                    </th>
                    {PRICING_PLANS.map((plan) => (
                      <td key={plan.id} role="cell" data-us={plan.recommended}>
                        <Cell value={value(plan)} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
        <p className="s-small">{t("limit.week_rule")}</p>
      </div>
    </section>
  );
}

function Cell({ value }: { value: string | boolean }) {
  const { t } = useLang();
  if (typeof value === "string") return value;
  const Icon = value ? Check : Minus;
  return (
    <span role="img" aria-label={t(value ? "pricing.included" : "pricing.not_included")}>
      <Icon size={20} aria-hidden />
    </span>
  );
}
