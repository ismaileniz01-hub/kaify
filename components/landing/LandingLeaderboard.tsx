"use client";

import { Flame, Trophy } from "lucide-react";
import { FlagImage } from "@/components/FlagImage";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { getCountryName } from "@/lib/country-names";

type RankedCountry = {
  rank: number;
  flagCode: string;
  totalStreaks: number;
};

/** A fixed example, labelled as one on the page. The real ranking is in the app. */
const EXAMPLE: readonly RankedCountry[] = [
  { rank: 1, flagCode: "us", totalStreaks: 4820 },
  { rank: 2, flagCode: "tr", totalStreaks: 4310 },
  { rank: 3, flagCode: "de", totalStreaks: 3260 },
  { rank: 4, flagCode: "pl", totalStreaks: 2140 },
  { rank: 5, flagCode: "gb", totalStreaks: 1790 },
];

function CountryRow({ country }: { country: RankedCountry }) {
  const { lang } = useLang();

  return (
    <li className="home-rank-row" data-rank={country.rank}>
      <span className="home-rank-badge" aria-hidden>
        {country.rank <= 3 ? <Trophy className="h-4 w-4" fill="currentColor" /> : country.rank}
      </span>
      <span className="sr-only">#{country.rank}</span>
      <span className="home-rank-flag">
        <FlagImage flagCode={country.flagCode} size={48} />
      </span>
      <span className="home-rank-text">
        <span className="home-rank-name">{getCountryName(country.flagCode, lang)}</span>
      </span>
      <span className="home-rank-streak">
        <Flame className="h-3.5 w-3.5" aria-hidden />
        {formatNumber(country.totalStreaks, lang, { notation: "compact", maximumFractionDigits: 1 })}
      </span>
    </li>
  );
}

export function LandingLeaderboard() {
  const { t } = useLang();

  return (
    <section id="leaderboard" className="home-section home-leaderboard" aria-labelledby="home-leaderboard-title">
      <div className="landing-container home-leaderboard-grid">
        <header className="home-head" data-reveal style={{ "--label-color": "#ffc861" } as React.CSSProperties}>
          <p className="landing-label">
            {t("landing.leaderboard.eyebrow")}
          </p>
          <h2 id="home-leaderboard-title" className="landing-display home-h2">
            {t("landing.leaderboard.headline")}{" "}
            <span className="home-h2-gold">{t("landing.leaderboard.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.leaderboard.description")}</p>
        </header>

        <div className="home-board-orbit">
          <div className="home-rank-card" data-tilt>
            <div className="home-rank-head">
              <span className="home-rank-head-title">
                {t("landing.leaderboard.top_countries")}
              </span>
              <span>{t("landing.leaderboard.total_streaks")}</span>
            </div>

            <ol className="home-rank-list">
              {EXAMPLE.map((country) => (
                <CountryRow key={country.flagCode} country={country} />
              ))}
            </ol>
            <p className="home-rank-example">{t("landing.leaderboard.example")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
