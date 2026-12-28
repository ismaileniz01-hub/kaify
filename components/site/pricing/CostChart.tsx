"use client";

import type { CSSProperties } from "react";
import { NUTRITIONIST_VISIT, TRAINER_SESSION } from "@/lib/marketing/market-prices";
import { PRICING_PLANS, formatPrice } from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";

/** The end of the scale, in dollars: every bar starts at $0. */
const SCALE = 100;
const share = (dollars: number) => `${(dollars / SCALE) * 100}%`;

/**
 * One hour of help against one month of Pro (its monthly price, the higher of
 * the two). The full part of a bar is the lower end of the range, the pale
 * part reaches to the upper end; every bar carries its numbers.
 */
export function CostChart() {
  const { t } = useLang();
  const pro = PRICING_PLANS.find((plan) => plan.recommended)!;
  const rows = [
    { key: "nutri", ...NUTRITIONIST_VISIT, sourceKey: "source2" },
    { key: "trainer", ...TRAINER_SESSION, sourceKey: "source1" },
    { key: "kaify", low: pro.priceMonthly, high: null, source: null, sourceKey: null },
  ];
  return (
    <section className="s-section s-cost">
      <div className="s-wrap s-cost__grid">
        <div className="s-cost__text">
          <h2 className="s-h2">{t("site.price.value.title")}</h2>
          <p className="s-lead">{t("site.price.value.body")}</p>
        </div>
        <figure>
          <dl>
            {rows.map((row) => (
              <div key={row.key} data-kaify={row.key === "kaify" || undefined}>
                <dt>{t(`site.price.value.${row.key}`)}</dt>
                <dd>
                  <span className="s-cost__track" aria-hidden>
                    {row.high ? <i style={{ "--to": share(row.high) } as CSSProperties} /> : null}
                    <b style={{ "--to": share(row.low) } as CSSProperties} />
                  </span>
                  <strong>
                    {row.high
                      ? t("site.price.value.range", { low: `$${row.low}`, high: `$${row.high}` })
                      : formatPrice(row.low)}
                  </strong>
                </dd>
              </div>
            ))}
          </dl>
          <figcaption className="s-small">
            {t("site.price.value.note")}{" "}
            {rows.map((row) =>
              row.source ? (
                <a key={row.key} href={row.source} target="_blank" rel="noreferrer nofollow">
                  {t(`site.price.value.${row.sourceKey}`)}
                </a>
              ) : null,
            )}
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
