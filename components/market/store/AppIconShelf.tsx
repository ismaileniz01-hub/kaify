"use client";

import type { CSSProperties } from "react";
import { Check, Info, Lock, Smartphone, Sparkles } from "lucide-react";
import { GemIcon } from "@/components/GemIcon";
import { APP_ICONS, appIconPreviewSrc, type AppIconId, type AppIconOffer } from "@/lib/app-icons";
import type { AppIconSupport } from "@/lib/native/app-icon";
import { useLang } from "@/lib/lang-context";

/** The market's app icons: buy one with gems, then put it on the home screen. */
export function AppIconShelf({
  owned,
  current,
  support,
  balance,
  busy,
  signedIn,
  onBuy,
  onApply,
}: {
  owned: readonly string[];
  /** The icon this device shows; null when it cannot be read (web, old build). */
  current: AppIconId | null;
  support: AppIconSupport | null;
  balance: number;
  busy: AppIconId | null;
  signedIn: boolean;
  onBuy: (icon: AppIconOffer) => void;
  onApply: (icon: AppIconOffer) => void;
}) {
  const { t } = useLang();
  const canApply = support?.supported === true;
  const note = !support
    ? null
    : support.platform === "web"
      ? t("market.icon.webNote")
      : !support.supported
        ? t("market.icon.updateNote")
        : support.platform === "android"
          ? t("market.icon.androidNote")
          : null;

  return (
    <section className="mk-icons" aria-labelledby="mk-icons-title">
      <header className="mk-icons__head">
        <h2 id="mk-icons-title" className="mk-icons__title">
          <Smartphone className="h-4 w-4" />
          {t("market.icon.title")}
        </h2>
        <p className="mk-icons__desc">{t("market.icon.desc")}</p>
      </header>

      {note ? (
        <p className="mk-icons__note">
          <Info className="h-4 w-4 shrink-0" />
          {note}
        </p>
      ) : null}

      <div className="mk-icons__grid">
        {APP_ICONS.map((icon, i) => {
          const name = icon.name ?? (icon.nameKey ? t(icon.nameKey) : icon.id);
          const has = icon.price === 0 || owned.includes(icon.id);
          const active = canApply && current === icon.id;
          const short = balance < icon.price;
          const isBusy = busy === icon.id;
          return (
            <article
              key={icon.id}
              className="mk-icon"
              data-rarity={icon.rarity}
              data-active={active || undefined}
              style={{ "--i": i, "--accent": icon.accent } as CSSProperties}
            >
              <div className="mk-icon__art">
                {/* eslint-disable-next-line @next/next/no-img-element -- small static preview */}
                <img src={appIconPreviewSrc(icon.id)} alt="" width={96} height={96} loading="lazy" decoding="async" />
              </div>
              <p className="mk-icon__name">{name}</p>
              <span className="mk-icon__rarity">{t(`market.rarity.${icon.rarity}`)}</span>
              {active ? (
                <span className="mk-aura__state">
                  <Check className="h-4 w-4" />
                  {t("market.in_use")}
                </span>
              ) : has ? (
                canApply ? (
                  <button
                    type="button"
                    className="mk-aura__btn"
                    data-kind="apply"
                    disabled={busy !== null}
                    aria-busy={isBusy || undefined}
                    onClick={() => onApply(icon)}
                  >
                    <Sparkles className="h-4 w-4" />
                    {isBusy ? t("market.applying") : t("market.apply")}
                  </button>
                ) : (
                  <span className="mk-aura__state mk-icon__owned">
                    <Check className="h-4 w-4" />
                    {t("market.icon.owned")}
                  </span>
                )
              ) : (
                <button
                  type="button"
                  className="mk-aura__btn"
                  data-kind={short || !signedIn ? "short" : "buy"}
                  disabled={busy !== null}
                  aria-busy={isBusy || undefined}
                  aria-label={`${t("market.buy")} · ${name} · ${icon.price}`}
                  onClick={() => onBuy(icon)}
                >
                  {short || !signedIn ? <Lock className="h-3.5 w-3.5" /> : <GemIcon size={14} />}
                  {isBusy ? t("market.buying") : icon.price}
                </button>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
