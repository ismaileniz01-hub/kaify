"use client";

import { Check, ShoppingCart, Sparkles, PartyPopper } from "lucide-react";
import { useState, useEffect, useCallback } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { useSession } from "@/lib/session-context";
import { apiGet, apiPost, apiPatch } from "@/lib/api/client";
import { BalanceChip } from "@/components/navigation/BalanceChip";
import { GemIcon } from "@/components/GemIcon";
import { useGem } from "@/lib/gem-context";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { errorToMessage } from "@/lib/i18n/api-error";
import { DailyChestBanner } from "@/components/market/DailyChestBanner";
import { MarketAuraPreview } from "@/components/market/MarketAuraPreview";
import { EmptyState } from "@/components/EmptyState";
import { MARKET_EFFECTS, type MarketEffect } from "@/lib/market-catalog";
import { AppHeader } from "@/components/navigation/AppHeader";
import { hapticImpact, hapticNotification } from "@/lib/native/haptics";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";

type EffectColor = MarketEffect;

const EFFECTS = MARKET_EFFECTS;
const STANDARD_EFFECTS = EFFECTS.filter((e) => !e.premium);
const PREMIUM_EFFECTS = EFFECTS.filter((e) => e.premium);

function MarketSectionHeader({
  id,
  label,
  description,
  premium = false,
}: {
  id: string;
  label: string;
  description?: string;
  premium?: boolean;
}) {
  return (
    <div className="market-section__heading">
      <div className="min-w-0">
        <h2
          id={id}
          className="ink-heading"
          data-premium={premium || undefined}
        >
          {label}
        </h2>
        {description ? (
          <p className="ink-meta mt-1 max-w-[34ch]">{description}</p>
        ) : null}
      </div>
    </div>
  );
}

export default function MarketPage() {
  const { t } = useLang();
  const { gemState, spend, refreshBalance } = useGem();
  const { ownedEffects, purchaseEffect, setAuraColor, auraColor, syncFromServer } = useKai();
  const { isAuthenticated, isLoading, refreshSession, streak } = useSession();
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [successEffect, setSuccessEffect] = useState<EffectColor | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshMarketState = useCallback(async () => {
    if (!isAuthenticated) return;
    const state = await apiGet<{ ownedIds: string[]; activeAura: string }>("/api/market");
    syncFromServer(state.ownedIds, state.activeAura);
  }, [isAuthenticated, syncFromServer]);

  useOfflineRetry(() => {
    void refreshMarketState().catch(() => undefined);
  });

  useEffect(() => {
    if (!isAuthenticated || isLoading) return;
    void refreshMarketState().catch(() => undefined);
  }, [isAuthenticated, isLoading, refreshMarketState]);

  const handleBuy = async (effect: EffectColor) => {
    if (ownedEffects.includes(effect.id)) return;
    if (gemState.balance < effect.price) return;

    setPurchasing(effect.id);
    setError(null);
    void hapticImpact("medium");

    if (isAuthenticated) {
      try {
        await apiPost<{ balance: number; itemId: string; activeAura: string }>(
          "/api/market/purchase",
          { itemId: effect.id },
        );
        await refreshMarketState();
        await refreshBalance?.();
        setSuccessEffect(effect);
        void hapticNotification("success");
      } catch (err) {
        setError(errorToMessage(err, t) || t("market.error.purchase"));
        void hapticNotification("error");
      } finally {
        setPurchasing(null);
      }
      return;
    }

    setTimeout(() => {
      const success = spend(effect.price, t("market.guest_purchase", { name: t(effect.nameKey) }));
      if (success) {
        purchaseEffect(effect.id);
        setSuccessEffect(effect);
        void hapticNotification("success");
      } else {
        setError(t("market.insufficient"));
        void hapticNotification("error");
      }
      setPurchasing(null);
    }, 800);
  };

  const handleApply = async (effect: EffectColor) => {
    setError(null);
    if (isAuthenticated) {
      setApplying(effect.id);
      try {
        await apiPatch<{ activeAura: string }>("/api/market/purchase", {
          itemId: effect.id,
        });
        await refreshMarketState();
      } catch (err) {
        setError(errorToMessage(err, t) || t("market.error.apply"));
        setApplying(null);
        return;
      }
      setApplying(null);
    } else {
      setAuraColor(effect.id);
    }
    setSuccessEffect(null);
  };

  const showGridSkeleton = isAuthenticated && isLoading;

  const renderEffectCard = (effect: EffectColor) => {
    const isOwned = ownedEffects.includes(effect.id);
    const isActive = auraColor === effect.id;
    const isBuying = purchasing === effect.id;
    const isApplying = applying === effect.id;
    const canAfford = gemState.balance >= effect.price;

    return (
      <div
        key={effect.id}
        className={`mk-card ${isBuying ? "mk-card--busy" : ""}`}
        data-active={isActive || undefined}
      >
        {effect.premium && (
          <span className="an-chip mk-card__badge">
            {t("market.premium_badge")}
          </span>
        )}

        <div className="relative flex items-center justify-center pb-3 pt-6">
          <MarketAuraPreview auraId={effect.id} />
        </div>

        <div className="relative px-3 pb-4 text-center">
          <h3 className="mk-card__name">{t(effect.nameKey)}</h3>
          <p className="mk-card__price">
            <span>{effect.price}</span>
            <GemIcon size={12} />
          </p>
          {isActive && (
            <span className="an-chip mt-2 inline-block">
              {t("market.active")}
            </span>
          )}
        </div>

        <div className="relative px-3 pb-4">
          {isOwned ? (
            isActive ? (
              <div className="mk-state">
                <Check className="h-4 w-4" />
                {t("market.in_use")}
              </div>
            ) : (
              <button
                onClick={() => void handleApply(effect)}
                disabled={isApplying}
                className="ink-button w-full disabled:opacity-60"
              >
                {isApplying ? (
                  <>
                    <div className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                    {t("market.applying")}
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" />
                    {t("market.apply")}
                  </>
                )}
              </button>
            )
          ) : (
            <button
              onClick={() => handleBuy(effect)}
              disabled={!canAfford || isBuying}
              className={`ink-button w-full ${canAfford ? "" : "mk-disabled"}`}
            >
              {isBuying ? (
                <>
                  <div className="h-4 w-4 animate-spin rounded-full border-2 border-current/30 border-t-current" />
                  {t("market.buying")}
                </>
              ) : (
                <>
                  <ShoppingCart className="h-4 w-4" />
                  {canAfford ? t("market.buy") : t("market.insufficient")}
                </>
              )}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="phone-shell relative flex h-dvh max-h-dvh flex-col overflow-x-hidden">
      <AppHeader
        backHref="/welcome"
        backLabel={t("nav.back")}
        title={t("market.title")}
        trailing={
          <>
            <BalanceChip
              gems={gemState.balance}
              freezies={isAuthenticated ? streak.freezieBalance : null}
            />
          </>
        }
      />

      <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-8 pt-4">
        <DailyChestBanner
          onClaimed={() => {
            void refreshBalance?.();
            void refreshSession();
          }}
        />

        {error && (
          <InlineAlert
            message={error}
            onDismiss={() => setError(null)}
            retryLabel={t("common.retry")}
          />
        )}

        {successEffect && (
          <div className="ink-panel mk-success ink-enter">
            <PartyPopper className="mx-auto mb-3 h-6 w-6 text-[var(--good)]" />
            <h3 className="ink-heading">
              {t("market.purchase_success")}
            </h3>
            <p className="mt-1 text-sm text-[var(--fg-2)]">
              <span className="font-semibold text-[var(--fg-1)]">
                {t(successEffect.nameKey)}
              </span>{" "}
              {t("market.earned_effect", { name: "" })}
            </p>

            <button
              onClick={() => handleApply(successEffect)}
              className="ink-button ink-button--primary touch-44 mx-auto mt-4"
            >
              <Sparkles className="h-4 w-4" />
              {t("market.apply")}
            </button>
          </div>
        )}

        {showGridSkeleton ? (
          <section className="market-section" aria-labelledby="market-standard-title">
            <MarketSectionHeader
              id="market-standard-title"
              label={t("market.catalog")}
              description={t("market.catalog.desc")}
            />
            <div className="grid grid-cols-2 gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div key={i} className="ink-skeleton h-52" />
              ))}
            </div>
          </section>
        ) : STANDARD_EFFECTS.length === 0 && PREMIUM_EFFECTS.length === 0 ? (
          <EmptyState
            title={t("market.empty.title")}
            subtitle={t("market.empty.subtitle")}
            icon={<ShoppingCart className="h-5 w-5" aria-hidden />}
            tone="info"
          />
        ) : (
          <>
            <section className="market-section" aria-labelledby="market-standard-title">
              <MarketSectionHeader
                id="market-standard-title"
                label={t("market.catalog")}
                description={t("market.catalog.desc")}
              />
              <div className="grid grid-cols-2 gap-3">
                {STANDARD_EFFECTS.map((effect) => renderEffectCard(effect))}
              </div>
            </section>

            {PREMIUM_EFFECTS.length > 0 && (
              <section
                className="market-section mt-4"
                data-premium="true"
                aria-labelledby="market-premium-title"
              >
                <MarketSectionHeader
                  id="market-premium-title"
                  label={t("market.premium_section")}
                  premium
                />
                <div className="grid grid-cols-2 gap-3">
                  {PREMIUM_EFFECTS.map((effect) => renderEffectCard(effect))}
                </div>
              </section>
            )}
          </>
        )}
      </main>
    </div>
  );
}
