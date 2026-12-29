"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight, Crown, Sparkles, Zap } from "lucide-react";
import { PremiumImage } from "@/components/ui/PremiumImage";
import { useUsage } from "@/components/usage/use-usage";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { formatTierLabel } from "@/lib/billing/tier-labels";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { useSession } from "@/lib/session-context";

const TIER_ICON = { essential: Sparkles, pro: Zap, premium_max: Crown } as const;

/** Who you are, which plan you have and how much of it is left. */
export function AccountHero() {
  const { t, lang } = useLang();
  const { profile, userProfile } = useSession();
  const { usage, loading } = useUsage();
  if (!profile || !userProfile) return <div className="ink-skeleton st-hero-skeleton" aria-hidden />;

  const TierIcon = TIER_ICON[profile.tier as keyof typeof TIER_ICON] ?? Sparkles;
  const initial = userProfile.name.trim().charAt(0).toLocaleUpperCase(lang) || "K";

  return (
    <section className="hb-card st-hero ink-enter" aria-label={t("settings.account")}>
      <span className="hb-sweep" aria-hidden />
      <Link
        href="/settings/profile"
        prefetch
        className="st-hero__who"
        onClick={() => void hapticSelection()}
      >
        <span className="st-avatar" aria-hidden>
          {profile.avatarUrl ? (
            <PremiumImage
              src={userProfile.avatar}
              alt=""
              width={56}
              height={56}
              className="avatar-photo h-full w-full"
              unoptimized={userProfile.avatar.startsWith("data:")}
            />
          ) : (
            initial
          )}
        </span>
        <span className="st-text">
          <span className="st-hero__name">{userProfile.name}</span>
          <span className="ink-meta">
            {t("myaccount.member_since", {
              date: formatDate(profile.createdAt, lang, { month: "long", year: "numeric" }),
            })}
          </span>
        </span>
        {profile.tier ? (
          <span className="st-plan">
            <TierIcon className="h-3.5 w-3.5" strokeWidth={2} aria-hidden />
            {formatTierLabel(profile.tier)}
          </span>
        ) : null}
        <ChevronRight className="st-chevron h-4 w-4 rtl:rotate-180" strokeWidth={2} aria-hidden />
      </Link>
      {usage?.tier ? (
        <Link
          href={MEMBERSHIP_PATH}
          prefetch
          className="st-hero__usage"
          aria-label={t("usage.title")}
          onClick={() => void hapticSelection()}
        >
          {[
            { id: "chat", label: t(usage.textWeek ? "settings.usage.chat_week" : "settings.usage.chat_month"), node: usage.textWeek ?? usage.textTokens },
            { id: "maya", label: t("settings.usage.meals"), node: usage.mayaPhoto },
            { id: "leo", label: t("settings.usage.body"), node: usage.leoPhoto },
          ].map(({ id, label, node }) => {
            const left = Math.max(0, 100 - Math.round(node.percent));
            return (
              <span key={id} className="st-usage" data-low={left <= 20}>
                <span className="ink-figure ink-figure--sm">
                  {id === "chat" ? formatNumber(left / 100, lang, { style: "percent" }) : formatNumber(Math.max(0, node.remaining), lang)}
                </span>
                <span className="ink-meta">{label}</span>
                <span className="ink-meter" data-tone={id === "chat" ? "kai" : id} style={{ "--fill": left / 100 } as CSSProperties}>
                  <span />
                </span>
              </span>
            );
          })}
        </Link>
      ) : loading ? (
        <div className="ink-skeleton st-hero__loading" aria-hidden />
      ) : null}
    </section>
  );
}
