"use client";

import { useEffect, useState } from "react";
import { Loader2, Smartphone } from "lucide-react";
import { GEM_PACKS, formatUsd, packBonusPercent, type GemPack } from "@/lib/billing/gem-packs";
import { buyPack, iapAvailable, packPrices } from "@/lib/billing/iap";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { GemArt } from "./GemArt";

export type PackOutcome =
  | { kind: "bought"; pack: GemPack; gemBalance: number | null; origin: Element | null }
  | { kind: "error" };

/**
 * Gem packs for real money. In the native app each card buys through the
 * store at the store's localized price; on the web the cards show the USD
 * price and point to the app, which is the only place gems are sold.
 */
export function GemPacks({
  userId,
  onOutcome,
}: {
  userId: string | null;
  onOutcome: (outcome: PackOutcome) => void;
}) {
  const { t, lang } = useLang();
  const [native, setNative] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [buying, setBuying] = useState<string | null>(null);
  const [showAppOnly, setShowAppOnly] = useState(false);

  useEffect(() => {
    let live = true;
    void (async () => {
      const ok = await iapAvailable(userId);
      if (!live) return;
      setNative(ok);
      if (ok && userId) {
        const map = await packPrices(userId).catch(() => ({}));
        if (live) setPrices(map);
      }
    })();
    return () => {
      live = false;
    };
  }, [userId]);

  const tap = async (pack: GemPack, card: Element | null) => {
    if (!native || !userId) {
      setShowAppOnly(true);
      return;
    }
    setBuying(pack.id);
    try {
      const result = await buyPack(userId, pack);
      if (result.status === "bought") {
        onOutcome({ kind: "bought", pack, gemBalance: result.gemBalance, origin: card });
      } else if (result.status === "unavailable") {
        onOutcome({ kind: "error" });
      }
    } catch {
      onOutcome({ kind: "error" });
    } finally {
      setBuying(null);
    }
  };

  return (
    <>
      <div className="mk-packs">
        {GEM_PACKS.map((pack, i) => {
          const bonus = packBonusPercent(pack);
          const price = prices[pack.productId] ?? formatUsd(pack.usd);
          return (
            <button
              key={pack.id}
              type="button"
              className="mk-pack"
              data-tier={pack.tier}
              data-badge={pack.badge}
              style={{ "--i": i } as React.CSSProperties}
              disabled={buying !== null}
              aria-busy={buying === pack.id || undefined}
              onClick={(event) => void tap(pack, event.currentTarget)}
            >
              {pack.badge ? (
                <span className="mk-pack__ribbon">
                  {pack.badge === "best" ? t("market.gems.best") : t("market.gems.popular")}
                </span>
              ) : null}
              <span className="mk-pack__name">{t(`market.gems.pack.${pack.id}`)}</span>
              <span className="mk-pack__art">
                <GemArt tier={pack.tier} size={pack.tier === 4 ? 112 : 80} />
              </span>
              <span className="mk-pack__gems">{formatNumber(pack.gems, lang)}</span>
              {bonus > 0 ? (
                <span className="mk-pack__bonus">{t("market.gems.bonus", { percent: bonus })}</span>
              ) : (
                <span className="mk-pack__bonus mk-pack__bonus--none" aria-hidden>
                  &nbsp;
                </span>
              )}
              <span className="mk-pack__price">
                {buying === pack.id ? <Loader2 className="h-4 w-4 animate-spin" /> : price}
              </span>
            </button>
          );
        })}
      </div>
      {showAppOnly ? (
        <p className="mk-packs__note" role="status">
          <Smartphone className="h-4 w-4 shrink-0" aria-hidden />
          {t("market.gems.app_only")}
        </p>
      ) : null}
    </>
  );
}
