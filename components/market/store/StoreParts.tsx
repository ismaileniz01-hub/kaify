"use client";

import type { CSSProperties, KeyboardEvent, ReactNode } from "react";
import { Check, Flame, Gift, Lock, Plus, Smartphone, Sparkles, Wand2 } from "lucide-react";
import { GemIcon } from "@/components/GemIcon";
import { MarketAuraPreview } from "@/components/market/MarketAuraPreview";
import { Figure } from "@/components/app-ui/Figure";
import type { MarketEffect } from "@/lib/market-catalog";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { GemArt } from "./GemArt";

export type Rarity = "common" | "rare" | "legendary";
export type StoreTab = "gems" | "effects" | "icons";
export const STORE_TABS: readonly StoreTab[] = ["gems", "effects", "icons"];

/** The store's sections: buy gems, then spend them on effects or app icons. */
export function StoreTabs({ tab, onChange }: { tab: StoreTab; onChange: (tab: StoreTab) => void }) {
  const { t } = useLang();
  const tabs: { id: StoreTab; label: string; icon: ReactNode }[] = [
    { id: "gems", label: t("market.tab.gems"), icon: <GemIcon size={16} /> },
    { id: "effects", label: t("market.tab.effects"), icon: <Wand2 className="h-4 w-4" /> },
    { id: "icons", label: t("market.tab.icons"), icon: <Smartphone className="h-4 w-4" /> },
  ];
  const move = (event: KeyboardEvent) => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    const at = STORE_TABS.indexOf(tab);
    const step = event.key === "ArrowRight" ? 1 : -1;
    const next = STORE_TABS[(at + step + STORE_TABS.length) % STORE_TABS.length];
    onChange(next);
    document.getElementById(`mk-tab-${next}`)?.focus();
  };
  return (
    <div className="mk-tabs" role="tablist" aria-label={t("market.title")} data-tab={tab} onKeyDown={move}>
      <span className="mk-tabs__thumb" aria-hidden />
      {tabs.map((item) => (
        <button
          key={item.id}
          id={`mk-tab-${item.id}`}
          type="button"
          role="tab"
          className="mk-tabs__tab"
          aria-selected={tab === item.id}
          aria-controls={`mk-panel-${item.id}`}
          tabIndex={tab === item.id ? 0 : -1}
          onClick={() => onChange(item.id)}
        >
          {item.icon}
          {item.label}
        </button>
      ))}
    </div>
  );
}

/** Rarity follows the catalog: premium auras are legendary, pricier ones rare. */
export function rarityOf(effect: MarketEffect): Rarity {
  if (effect.premium) return "legendary";
  return effect.price > 300 ? "rare" : "common";
}

/** The wallet at the top: the balance, a way to buy more and ways to earn. */
export function GemWallet({ balance, onBuy }: { balance: number; onBuy: () => void }) {
  const { t, lang } = useLang();
  return (
    <section className="mk-wallet" aria-label={t("market.wallet.title")}>
      <div className="mk-wallet__art" aria-hidden>
        <GemArt tier={3} size={120} />
      </div>
      <p className="mk-wallet__label">{t("market.wallet.title")}</p>
      <p className="mk-wallet__balance">
        <Figure value={balance} format={(n) => formatNumber(Math.round(n), lang)} size="lg" />
        <GemIcon size={20} />
      </p>
      <button type="button" className="mk-wallet__buy" onClick={onBuy}>
        <Plus className="h-4 w-4" strokeWidth={2.6} />
        {t("market.wallet.buy")}
      </button>
      <ul className="mk-wallet__earn">
        <li>
          <Flame className="h-3.5 w-3.5" />
          {t("market.wallet.earn_checkin")}
        </li>
        <li>
          <Gift className="h-3.5 w-3.5" />
          {t("market.wallet.earn_chest")}
        </li>
      </ul>
    </section>
  );
}

type AuraActions = {
  owned: boolean;
  active: boolean;
  busy: boolean;
  canAfford: boolean;
  onBuy: () => void;
  onApply: () => void;
};

function AuraButton({ effect, owned, active, busy, canAfford, onBuy, onApply }: AuraActions & { effect: MarketEffect }) {
  const { t } = useLang();
  if (owned && active) {
    return (
      <span className="mk-aura__state">
        <Check className="h-4 w-4" />
        {t("market.in_use")}
      </span>
    );
  }
  if (owned) {
    return (
      <button type="button" className="mk-aura__btn" data-kind="apply" onClick={onApply} disabled={busy}>
        <Sparkles className="h-4 w-4" />
        {busy ? t("market.applying") : t("market.apply")}
      </button>
    );
  }
  return (
    <button
      type="button"
      className="mk-aura__btn"
      data-kind={canAfford ? "buy" : "short"}
      onClick={onBuy}
      disabled={busy}
      aria-label={`${t("market.buy")} · ${effect.price}`}
    >
      {canAfford ? <GemIcon size={14} /> : <Lock className="h-3.5 w-3.5" />}
      {busy ? t("market.buying") : effect.price}
    </button>
  );
}

/** One aura in the grid, framed by its rarity. */
export function AuraCard({ effect, index, ...actions }: AuraActions & { effect: MarketEffect; index: number }) {
  const { t } = useLang();
  const rarity = rarityOf(effect);
  return (
    <article
      className="mk-aura"
      data-rarity={rarity}
      data-active={actions.active || undefined}
      data-owned={actions.owned || undefined}
      style={{ "--i": index } as CSSProperties}
    >
      <span className="mk-aura__rarity">{t(`market.rarity.${rarity}`)}</span>
      <div className="mk-aura__stage">
        <MarketAuraPreview auraId={effect.id} />
      </div>
      <h3 className="mk-aura__name">{t(effect.nameKey)}</h3>
      <AuraButton effect={effect} {...actions} />
    </article>
  );
}

/** Aura of the day: one legendary aura, large, picked by the date. */
export function FeaturedAura({ effect, ...actions }: AuraActions & { effect: MarketEffect }) {
  const { t } = useLang();
  return (
    <section className="mk-featured" aria-labelledby="mk-featured-title">
      <div className="mk-featured__stage">
        <div className="mk-featured__rays" aria-hidden />
        <div className="mk-featured__preview">
          <MarketAuraPreview auraId={effect.id} />
        </div>
      </div>
      <div className="mk-featured__body">
        <p className="mk-featured__kicker">
          <Sparkles className="h-3.5 w-3.5" />
          {t("market.featured")}
        </p>
        <h2 id="mk-featured-title" className="mk-featured__name">
          {t(effect.nameKey)}
        </h2>
        <span className="mk-aura__rarity" data-inline>
          {t("market.rarity.legendary")}
        </span>
        <AuraButton effect={effect} {...actions} />
      </div>
    </section>
  );
}
