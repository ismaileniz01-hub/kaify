"use client";

import { ShoppingCart, Sparkles, PartyPopper } from "lucide-react";
import { useState, useEffect, useCallback, useRef } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { useSession } from "@/lib/session-context";
import { apiGet, apiPost, apiPatch } from "@/lib/api/client";
import { BalanceChip } from "@/components/navigation/BalanceChip";
import { useGem } from "@/lib/gem-context";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { errorToMessage } from "@/lib/i18n/api-error";
import { DailyChestBanner } from "@/components/market/DailyChestBanner";
import {
  AuraCard,
  FeaturedAura,
  GemWallet,
  STORE_TABS,
  StoreTabs,
  type StoreTab,
} from "@/components/market/store/StoreParts";
import { AppIconShelf } from "@/components/market/store/AppIconShelf";
import type { AppIconId, AppIconOffer } from "@/lib/app-icons";
import {
  appIconSupport,
  currentAppIcon,
  setAppIcon,
  type AppIconSupport,
} from "@/lib/native/app-icon";
import { GemPacks, type PackOutcome } from "@/components/market/store/GemPacks";
import { FreezieShelf, FREEZIE_OFFERS, type FreezieOfferId } from "@/components/market/store/FreezieShelf";
import { celebrate } from "@/components/app-ui/celebrate";
import { useToast } from "@/components/ui/ToastProvider";
import { formatNumber } from "@/lib/i18n/format";
import { EmptyState } from "@/components/EmptyState";
import { MARKET_EFFECTS, type MarketEffect } from "@/lib/market-catalog";
import { AppHeader } from "@/components/navigation/AppHeader";
import { hapticImpact, hapticNotification } from "@/lib/native/haptics";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";

type EffectColor = MarketEffect;

const EFFECTS = MARKET_EFFECTS;
const STANDARD_EFFECTS = EFFECTS.filter((e) => !e.premium);
const PREMIUM_EFFECTS = EFFECTS.filter((e) => e.premium);

/** Today's featured legendary aura: the same for everyone on a given day. */
function featuredFor(date: Date): EffectColor | null {
  if (PREMIUM_EFFECTS.length === 0) return null;
  const day = Math.floor(date.getTime() / 86_400_000);
  return PREMIUM_EFFECTS[day % PREMIUM_EFFECTS.length];
}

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
        <h2 id={id} className="ink-heading" data-premium={premium || undefined}>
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
  const { t, lang } = useLang();
  const { toast } = useToast();
  const { gemState, spend, refreshBalance } = useGem();
  const {
    ownedEffects,
    purchaseEffect,
    setAuraColor,
    auraColor,
    syncFromServer,
  } = useKai();
  const { isAuthenticated, isLoading, refreshSession, streak, profile } =
    useSession();
  const packsRef = useRef<HTMLElement>(null);
  const [featured, setFeatured] = useState<EffectColor | null>(null);
  const [tab, setTab] = useState<StoreTab>("gems");
  useEffect(() => {
    setFeatured(featuredFor(new Date()));
    const requested = new URLSearchParams(window.location.search).get("tab");
    const initial = STORE_TABS.find((id) => id === requested);
    if (initial) setTab(initial);
  }, []);

  // Which icon this phone shows, and whether it can change it at all.
  const [iconSupport, setIconSupport] = useState<AppIconSupport | null>(null);
  const [currentIcon, setCurrentIcon] = useState<AppIconId | null>(null);
  const [ownedIcons, setOwnedIcons] = useState<string[]>([]);
  const [iconBusy, setIconBusy] = useState<AppIconId | null>(null);
  useEffect(() => {
    let alive = true;
    void appIconSupport().then(async (support) => {
      if (!alive) return;
      setIconSupport(support);
      if (!support.supported) return;
      const icon = await currentAppIcon();
      if (alive) setCurrentIcon(icon);
    });
    return () => {
      alive = false;
    };
  }, []);

  const openTab = useCallback((next: StoreTab, focusPacks = false) => {
    setTab(next);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", next);
    window.history.replaceState(window.history.state, "", url);
    requestAnimationFrame(() => {
      if (focusPacks)
        packsRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      else packsRef.current?.closest(".mk-store")?.scrollTo({ top: 0 });
    });
  }, []);
  const [purchasing, setPurchasing] = useState<string | null>(null);
  const [applying, setApplying] = useState<string | null>(null);
  const [successEffect, setSuccessEffect] = useState<EffectColor | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refreshMarketState = useCallback(async () => {
    if (!isAuthenticated) return;
    const state = await apiGet<{
      ownedIds: string[];
      activeAura: string;
      ownedIcons?: string[];
    }>("/api/market");
    syncFromServer(state.ownedIds, state.activeAura);
    setOwnedIcons(state.ownedIcons ?? []);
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
      const success = spend(
        effect.price,
        t("market.guest_purchase", { name: t(effect.nameKey) }),
      );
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

  const actionsFor = (effect: EffectColor) => ({
    owned: ownedEffects.includes(effect.id),
    active: auraColor === effect.id,
    busy: purchasing === effect.id || applying === effect.id,
    canAfford: gemState.balance >= effect.price,
    onBuy: () => {
      if (gemState.balance < effect.price) {
        openTab("gems", true);
        return;
      }
      void handleBuy(effect);
    },
    onApply: () => void handleApply(effect),
  });

  const [buyingFreezie, setBuyingFreezie] = useState<FreezieOfferId | "cash" | null>(null);
  const handleBuyFreezies = async (offerId: FreezieOfferId) => {
    const offer = FREEZIE_OFFERS.find((o) => o.id === offerId);
    if (!offer) return;
    if (gemState.balance < offer.price) {
      openTab("gems", true);
      return;
    }
    setBuyingFreezie(offerId);
    void hapticImpact("medium");
    try {
      await apiPost<{ gemBalance: number; freezieBalance: number }>("/api/market/freezies", {
        offer: offerId,
      });
      await Promise.all([refreshBalance?.(), refreshSession()]);
      celebrate(document.querySelector(".mk-freeze"), {
        colors: ["#bfe6ff", "#7cc4ff", "#ffffff", "#a98bff"],
        count: 36,
      });
      toast({ title: t("market.freezie.bought", { count: offer.count }), tone: "success" });
      void hapticNotification("success");
    } catch (err) {
      toast({ title: errorToMessage(err, t) || t("market.freezie.error"), tone: "error" });
      void hapticNotification("error");
    } finally {
      setBuyingFreezie(null);
    }
  };

  const applyIcon = async (icon: AppIconOffer) => {
    if (!iconSupport?.supported) return;
    setIconBusy(icon.id);
    try {
      const { pending } = await setAppIcon(icon.id);
      setCurrentIcon(icon.id);
      toast({
        title: pending ? t("market.icon.appliedLater") : t("market.icon.applied"),
        tone: "success",
      });
      void hapticNotification("success");
    } catch {
      toast({ title: t("market.icon.applyError"), tone: "error" });
      void hapticNotification("error");
    } finally {
      setIconBusy(null);
    }
  };

  const handleBuyIcon = async (icon: AppIconOffer) => {
    if (!isAuthenticated) {
      toast({ title: t("market.icon.signin"), tone: "info" });
      return;
    }
    if (gemState.balance < icon.price) {
      openTab("gems", true);
      return;
    }
    setIconBusy(icon.id);
    void hapticImpact("medium");
    try {
      await apiPost<{ gemBalance: number; iconId: string }>("/api/market/icons", {
        icon: icon.id,
      });
      setOwnedIcons((list) => (list.includes(icon.id) ? list : [...list, icon.id]));
      await Promise.all([refreshMarketState().catch(() => undefined), refreshBalance?.()]);
      celebrate(document.querySelector(".mk-icons"), {
        colors: [icon.accent, "#ffd27a", "#ffffff"],
        count: 40,
      });
    } catch (err) {
      toast({ title: errorToMessage(err, t) || t("market.icon.error"), tone: "error" });
      void hapticNotification("error");
      setIconBusy(null);
      return;
    }
    setIconBusy(null);
    if (iconSupport?.supported) {
      await applyIcon(icon);
    } else {
      toast({ title: t("market.icon.bought"), tone: "success" });
      void hapticNotification("success");
    }
  };

  // A Freezie for $0.99 in the store app (RevenueCat), next to the gem offers.
  const [freezieCash, setFreezieCash] = useState<{ price: string | null } | null>(null);
  const cashUserId = isAuthenticated ? (profile?.id ?? null) : null;
  useEffect(() => {
    let live = true;
    void (async () => {
      const { iapAvailable, packPrices } = await import("@/lib/billing/iap");
      if (!cashUserId || !(await iapAvailable(cashUserId))) return;
      const { FREEZIE_PRODUCT } = await import("@/lib/billing/gem-packs");
      const prices = await packPrices(cashUserId).catch((): Record<string, string> => ({}));
      if (live) setFreezieCash({ price: prices[FREEZIE_PRODUCT.productId] ?? null });
    })().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [cashUserId]);

  const handleBuyFreezieCash = async () => {
    if (!cashUserId) return;
    setBuyingFreezie("cash");
    void hapticImpact("medium");
    try {
      const { buyFreezie } = await import("@/lib/billing/iap");
      const result = await buyFreezie(cashUserId);
      if (result.status === "cancelled") return;
      if (result.status === "unavailable") throw new Error("unavailable");
      await Promise.all([refreshBalance?.(), refreshSession()]);
      celebrate(document.querySelector(".mk-freeze"), {
        colors: ["#bfe6ff", "#7cc4ff", "#ffffff", "#a98bff"],
        count: 36,
      });
      toast({ title: t("market.freezie.bought", { count: 1 }), tone: "success" });
      void hapticNotification("success");
    } catch {
      toast({ title: t("market.freezie.error"), tone: "error" });
      void hapticNotification("error");
    } finally {
      setBuyingFreezie(null);
    }
  };

  const onPackOutcome = (outcome: PackOutcome) => {
    if (outcome.kind === "error") {
      toast({ title: t("market.gems.error"), tone: "error" });
      void hapticNotification("error");
      return;
    }
    void hapticNotification("success");
    celebrate(outcome.origin, {
      colors: ["#b48cff", "#ff7aa2", "#7cc4ff", "#ffc861"],
      count: 46,
    });
    toast({
      title:
        outcome.gemBalance === null
          ? t("market.gems.pending")
          : t("market.gems.bought", {
              gems: formatNumber(outcome.pack.gems, lang),
            }),
      tone: "success",
    });
    void refreshBalance?.();
  };

  const auraGrid = (list: EffectColor[]) => (
    <div className="mk-aura-grid">
      {list.map((effect, i) => (
        <AuraCard
          key={effect.id}
          effect={effect}
          index={i}
          {...actionsFor(effect)}
        />
      ))}
    </div>
  );

  const userId = isAuthenticated ? (profile?.id ?? null) : null;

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

      <main className="mk-store flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-4 pb-8 pt-3">
        <StoreTabs tab={tab} onChange={(next) => openTab(next)} />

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
            <h3 className="ink-heading">{t("market.purchase_success")}</h3>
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

        <div
          id="mk-panel-gems"
          role="tabpanel"
          aria-labelledby="mk-tab-gems"
          hidden={tab !== "gems"}
          className="mk-panel"
        >
          <GemWallet
            balance={gemState.balance}
            onBuy={() =>
              packsRef.current?.scrollIntoView({
                behavior: "smooth",
                block: "start",
              })
            }
          />

          <DailyChestBanner
            onClaimed={() => {
              void refreshBalance?.();
              void refreshSession();
            }}
          />

          <section
            ref={packsRef}
            className="market-section mk-packs-section"
            aria-labelledby="market-gems-title"
          >
            <MarketSectionHeader
              id="market-gems-title"
              label={t("market.gems.title")}
              description={t("market.gems.desc")}
            />
            <GemPacks userId={userId} onOutcome={onPackOutcome} />
          </section>
        </div>

        <div
          id="mk-panel-effects"
          role="tabpanel"
          aria-labelledby="mk-tab-effects"
          hidden={tab !== "effects"}
          className="mk-panel"
        >
          {isAuthenticated ? (
            <FreezieShelf
              held={streak.freezieBalance ?? 0}
              balance={gemState.balance}
              busy={buyingFreezie}
              onBuy={(offer) => void handleBuyFreezies(offer)}
              cash={freezieCash ? { price: freezieCash.price, onBuy: () => void handleBuyFreezieCash() } : null}
            />
          ) : null}

          {showGridSkeleton ? (
            <section
              className="market-section"
              aria-labelledby="market-standard-title"
            >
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
              {featured ? (
                <FeaturedAura effect={featured} {...actionsFor(featured)} />
              ) : null}

              {PREMIUM_EFFECTS.length > 0 && (
                <section
                  className="market-section"
                  data-premium="true"
                  aria-labelledby="market-premium-title"
                >
                  <MarketSectionHeader
                    id="market-premium-title"
                    label={t("market.premium_section")}
                    premium
                  />
                  {auraGrid(PREMIUM_EFFECTS)}
                </section>
              )}

              <section
                className="market-section"
                aria-labelledby="market-standard-title"
              >
                <MarketSectionHeader
                  id="market-standard-title"
                  label={t("market.catalog")}
                  description={t("market.catalog.desc")}
                />
                {auraGrid(STANDARD_EFFECTS)}
              </section>
            </>
          )}
        </div>

        <div
          id="mk-panel-icons"
          role="tabpanel"
          aria-labelledby="mk-tab-icons"
          hidden={tab !== "icons"}
          className="mk-panel"
        >
          <AppIconShelf
            owned={ownedIcons}
            current={currentIcon}
            support={iconSupport}
            balance={gemState.balance}
            busy={iconBusy}
            signedIn={isAuthenticated}
            onBuy={(icon) => void handleBuyIcon(icon)}
            onApply={(icon) => void applyIcon(icon)}
          />
        </div>
      </main>
    </div>
  );
}
