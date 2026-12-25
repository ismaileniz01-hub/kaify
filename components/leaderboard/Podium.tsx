"use client";

import type { CSSProperties } from "react";
import { Crown, Flame, Users } from "lucide-react";
import { FlagImage } from "@/components/FlagImage";
import { Figure } from "@/components/app-ui/Figure";
import { localizedCountryName } from "@/lib/country-names";
import { formatNumber } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";

export type PodiumEntry = {
  countryCode: string;
  flagCode: string;
  totalStreak: number;
  userCount: number;
};

type Lang = Parameters<typeof formatNumber>[1];

/* Visual order is 2 · 1 · 3; the steps rise 3rd, 2nd, then the winner. */
const ORDER = [1, 0, 2] as const;
const RISE_ORDER: Record<number, number> = { 1: 2, 2: 1, 3: 0 };

/** The top three countries on a podium: flag, streak total and a rising step. */
export function Podium({
  top,
  userCountry,
  lang,
}: {
  top: PodiumEntry[];
  userCountry: string | null;
  lang: Lang;
}) {
  const { t } = useLang();
  if (top.length < 3) return null;
  return (
    <section className="lr-podium ink-enter" aria-labelledby="lr-podium-title">
      <h2 id="lr-podium-title" className="ink-kicker lr-podium__title">
        {t("leaderboard.top_countries")}
      </h2>
      <ol className="lr-podium__stage">
        {ORDER.map((index) => {
          const entry = top[index];
          const rank = index + 1;
          const isUser = entry.countryCode === userCountry;
          const name = localizedCountryName(entry.countryCode, lang);
          return (
            <li
              key={entry.countryCode}
              className="lr-podium__spot"
              data-rank={rank}
              data-user={isUser || undefined}
              style={{ "--rise": RISE_ORDER[rank] } as CSSProperties}
              aria-label={`#${rank} ${name}`}
            >
              {rank === 1 ? <span className="lr-podium__beam" aria-hidden /> : null}
              <div className="lr-podium__flag" aria-hidden>
                {rank === 1 ? <Crown className="lr-podium__crown" /> : null}
                <span className="lr-podium__disc">
                  <FlagImage flagCode={entry.flagCode} size={rank === 1 ? 68 : 54} className="h-full w-full object-cover" />
                </span>
              </div>
              <p className="lr-podium__name">
                {name}
                {isUser ? <span className="lr-row__you">{t("leaderboard.you")}</span> : null}
              </p>
              <p className="lr-podium__streak">
                <Flame className="h-3.5 w-3.5" aria-hidden />
                <Figure value={entry.totalStreak} format={(n) => formatNumber(Math.round(n), lang)} size="sm" />
              </p>
              <div className="lr-podium__step">
                <span className="lr-podium__rank">{rank}</span>
                <span className="lr-podium__users" title={t("leaderboard.country_users", { count: entry.userCount })}>
                  <Users className="h-3 w-3" aria-hidden />
                  {formatNumber(entry.userCount, lang)}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
