"use client";

import type { CSSProperties } from "react";
import { Lock, Snowflake } from "lucide-react";
import { GemIcon } from "@/components/GemIcon";
import { useLang } from "@/lib/lang-context";
import { FREEZIE_PRODUCT, formatUsd } from "@/lib/billing/gem-packs";

export type FreezieOfferId = "single" | "triple";

/** Mirrors buy_freezies (K-121): the server holds the real prices. */
export const FREEZIE_OFFERS: readonly { id: FreezieOfferId; count: number; price: number }[] = [
  { id: "single", count: 1, price: 200 },
  { id: "triple", count: 3, price: 500 },
];
export const FREEZIE_MAX_HELD = 5;

const SINGLE_PRICE = FREEZIE_OFFERS[0].price;

/**
 * Streak protection: freezies for gems, next to the auras. In the store app
 * one Freezie can also be bought for $0.99 (cash), at the store's own price.
 */
export function FreezieShelf({
  held,
  balance,
  busy,
  onBuy,
  cash,
}: {
  held: number;
  balance: number;
  busy: FreezieOfferId | "cash" | null;
  onBuy: (offer: FreezieOfferId) => void;
  /** Set only where the store can sell it (native app with a store key). */
  cash?: { price: string | null; onBuy: () => void } | null;
}) {
  const { t } = useLang();
  return (
    <section className="mk-freeze" aria-labelledby="mk-freeze-title">
      <header className="mk-freeze__head">
        <div>
          <h2 id="mk-freeze-title" className="mk-freeze__title">
            <Snowflake className="h-4 w-4" />
            {t("market.freezie.title")}
          </h2>
          <p className="mk-freeze__desc">{t("market.freezie.desc", { max: FREEZIE_MAX_HELD })}</p>
        </div>
        <span className="mk-freeze__held">
          {t("market.freezie.held", { count: held, max: FREEZIE_MAX_HELD })}
        </span>
      </header>
      <div className="mk-freeze__offers">
        {FREEZIE_OFFERS.map((offer, i) => {
          const full = held + offer.count > FREEZIE_MAX_HELD;
          const short = balance < offer.price;
          const saving = offer.count * SINGLE_PRICE - offer.price;
          return (
            <article key={offer.id} className="mk-freeze__offer" style={{ "--i": i } as CSSProperties}>
              <div className="mk-freeze__flakes" aria-hidden>
                {Array.from({ length: offer.count }, (_, n) => (
                  <Snowflake key={n} className="mk-freeze__flake" style={{ "--n": n } as CSSProperties} />
                ))}
              </div>
              <p className="mk-freeze__count">{t("market.freezie.count", { count: offer.count })}</p>
              {saving > 0 ? (
                <span className="mk-pack__bonus">{t("market.freezie.save", { gems: saving })}</span>
              ) : (
                <span className="mk-pack__bonus mk-pack__bonus--none" aria-hidden>
                  &nbsp;
                </span>
              )}
              <button
                type="button"
                className="mk-aura__btn"
                data-kind={full || short ? "short" : "freeze"}
                disabled={full || busy !== null}
                aria-busy={busy === offer.id || undefined}
                onClick={() => onBuy(offer.id)}
              >
                {full ? (
                  t("market.freezie.full")
                ) : (
                  <>
                    {short ? <Lock className="h-3.5 w-3.5" /> : <GemIcon size={14} />}
                    {busy === offer.id ? t("market.buying") : offer.price}
                  </>
                )}
              </button>
            </article>
          );
        })}
        {cash ? (
          <article className="mk-freeze__offer" style={{ "--i": FREEZIE_OFFERS.length } as CSSProperties}>
            <div className="mk-freeze__flakes" aria-hidden>
              <Snowflake className="mk-freeze__flake" style={{ "--n": 0 } as CSSProperties} />
            </div>
            <p className="mk-freeze__count">{t("market.freezie.count", { count: FREEZIE_PRODUCT.freezies })}</p>
            <span className="mk-pack__bonus mk-pack__bonus--none" aria-hidden>
              &nbsp;
            </span>
            <button
              type="button"
              className="mk-aura__btn"
              data-kind="freeze"
              disabled={busy !== null}
              aria-busy={busy === "cash" || undefined}
              aria-label={t("market.freezie.cash_label", { price: cash.price ?? formatUsd(FREEZIE_PRODUCT.usd) })}
              onClick={cash.onBuy}
            >
              {busy === "cash" ? t("market.buying") : (cash.price ?? formatUsd(FREEZIE_PRODUCT.usd))}
            </button>
          </article>
        ) : null}
      </div>
    </section>
  );
}
