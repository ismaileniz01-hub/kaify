"use client";

import Link from "next/link";
import { useState } from "react";
import { AlertTriangle, Flame, Snowflake } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { computeStreakDrama } from "@/lib/streak-drama";

type Props = {
  currentStreak: number;
  lastCheckInDate: string | null;
  freezieBalance: number;
  /** Home: check in right here instead of opening the streak page. */
  onCheckIn?: () => Promise<void>;
};

export function StreakAtRiskBanner({
  currentStreak,
  lastCheckInDate,
  freezieBalance,
  onCheckIn,
}: Props) {
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const drama = computeStreakDrama({ currentStreak, lastCheckInDate, freezieBalance });

  if (drama.variant === "none") return null;

  const variant = drama.variant;
  const configs = {
    at_risk: {
      icon: Flame,
      gradient: "from-orange-950/60 to-red-950/40 border-orange-400/40",
      titleKey: "streak.drama.at_risk.title",
      bodyKey: "streak.drama.at_risk.body",
      iconClass: "text-orange-400",
    },
    freezie_save: {
      icon: Snowflake,
      gradient: "from-cyan-950/50 to-blue-950/40 border-cyan-400/40",
      titleKey: "streak.drama.freezie.title",
      bodyKey: "streak.drama.freezie.body",
      iconClass: "text-cyan-300",
    },
    lost_day: {
      icon: AlertTriangle,
      gradient: "from-red-950/60 to-zinc-950/40 border-red-500/40",
      titleKey: "streak.drama.lost.title",
      bodyKey: "streak.drama.lost.body",
      iconClass: "text-red-400",
    },
  } as const;

  const config = configs[variant];

  const Icon = config.icon;

  if (onCheckIn && variant === "at_risk") {
    return (
      <div className="ink-panel sk-risk p-4" data-variant={variant}>
        <Link href="/streak" className="ink-press flex items-start gap-3">
          <div className="sk-risk__icon mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center">
            <Icon className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <p className="ink-heading">{t(config.titleKey, { streak: currentStreak })}</p>
            <p className="mt-1 text-[13px] leading-relaxed text-[var(--fg-2)]">
              {t(config.bodyKey, { streak: currentStreak, days: drama.daysSinceCheckIn })}
            </p>
          </div>
        </Link>
        <button
          type="button"
          className="ink-button ink-button--primary sk-risk__cta mt-3 w-full"
          disabled={busy}
          onClick={() => {
            setBusy(true);
            void onCheckIn().finally(() => setBusy(false));
          }}
        >
          <Flame className="h-4 w-4" aria-hidden />
          {t("home.weekly_review.check_in.cta")}
        </button>
      </div>
    );
  }

  return (
    <Link
      href="/streak"
      className="ink-panel sk-risk ink-press block p-4"
      data-variant={variant}
    >
      <div className="flex items-start gap-3">
        <div className="sk-risk__icon mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center">
          <Icon className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="ink-heading">
            {t(config.titleKey, { streak: currentStreak })}
          </p>
          <p className="mt-1 text-[13px] leading-relaxed text-[var(--fg-2)]">
            {t(config.bodyKey, { streak: currentStreak, days: drama.daysSinceCheckIn })}
          </p>
          <p className="mt-2 text-xs font-semibold text-[var(--fg-1)]">
            {t("streak.drama.cta")}
          </p>
        </div>
      </div>
    </Link>
  );
}
