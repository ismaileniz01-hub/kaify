"use client";

import Link from "next/link";
import { TRAINER_SESSION } from "@/lib/marketing/market-prices";
import { PRICING_PLANS, formatPrice, getYearlyMonthlyEquivalent } from "@/lib/marketing/pricing-plans";
import { useLang } from "../texts";

const COLUMNS = ["app", "chat", "trainer"] as const;

/** Kaify next to the other choices, including the row it loses. */
export function Compare() {
  const { t } = useLang();
  const prices = {
    price: formatPrice(getYearlyMonthlyEquivalent(PRICING_PLANS[0])),
    low: `$${TRAINER_SESSION.low}`,
    high: `$${TRAINER_SESSION.high}`,
  };
  return (
    <section id="compare" className="s-section s-light s-compare">
      <div className="s-wrap">
        <header className="s-head">
          <h2 className="s-h2" id="compare-title">
            {t("site.compare.title")}
          </h2>
          <p className="s-lead">{t("site.compare.body")}</p>
        </header>

        <div className="s-table" role="region" aria-labelledby="compare-title" tabIndex={0}>
          <table role="table">
            <thead role="rowgroup">
              <tr role="row">
                <td role="cell" />
                <th role="columnheader" scope="col" data-us>
                  Kaify
                </th>
                {COLUMNS.map((column) => (
                  <th key={column} role="columnheader" scope="col">
                    {t(`site.compare.col.${column}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {[1, 2, 3, 4, 5, 6].map((row) => (
                <tr key={row} role="row">
                  <th role="rowheader" scope="row">
                    {t(`site.compare.${row}.label`)}
                  </th>
                  <td role="cell" data-us data-label="Kaify">
                    {t(`site.compare.${row}.kaify`, prices)}
                  </td>
                  {COLUMNS.map((column) => (
                    <td key={column} role="cell" data-label={t(`site.compare.col.${column}`)}>
                      {t(`site.compare.${row}.${column}`, prices)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="s-compare__person">{t("site.compare.person")}</p>
      </div>
    </section>
  );
}

export function Safety() {
  const { t } = useLang();
  return (
    <section id="safety" className="s-section s-light s-safety">
      <div className="s-wrap">
        <h2 className="s-h2">{t("site.safe.title")}</h2>
        <ul>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <li key={n}>
              <h3 className="s-h3">{t(`site.safe.${n}.title`)}</h3>
              <p>{t(`site.safe.${n}.body`)}</p>
            </li>
          ))}
        </ul>
        <Link href="/trust" className="s-link">
          {t("site.safe.more")}
        </Link>
      </div>
    </section>
  );
}
