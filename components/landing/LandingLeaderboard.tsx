"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { Flame, TrendingUp, Trophy } from "lucide-react";
import { FlagImage } from "@/components/FlagImage";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { getCountryName } from "@/lib/country-names";
import type { CountryLeaderboardDTO } from "@/lib/types/domain.types";
import { appScreen } from "@/lib/marketing/app-screens";

const RANK_COLORS = ["#ffc861", "#d4d4e8", "#e0995e", "#b48cff", "#5aa9ff"] as const;

type RankedCountry = {
  rank: number;
  flagCode: string;
  name: string;
  users: number;
  totalStreaks: number;
  color: string;
};

/** Flags drift on an orbit around the board (decoration, wide screens only). */
const ORBIT_FLAGS = [
  { flagCode: "tr", x: "-7%", y: "8%", size: 54, delay: 0, duration: 7 },
  { flagCode: "es", x: "101%", y: "4%", size: 48, delay: 0.8, duration: 8 },
  { flagCode: "br", x: "-10%", y: "44%", size: 44, delay: 1.6, duration: 6.5 },
  { flagCode: "ca", x: "104%", y: "40%", size: 50, delay: 2.4, duration: 7.5 },
  { flagCode: "jp", x: "-5%", y: "82%", size: 42, delay: 0.4, duration: 8.5 },
  { flagCode: "in", x: "100%", y: "84%", size: 40, delay: 2, duration: 6.8 },
];

function CountryRow({ country }: { country: RankedCountry }) {
  const { lang, t } = useLang();
  const isTop = country.rank <= 3;

  return (
    <li
      className="home-rank-row"
      style={{ "--row-color": country.color } as React.CSSProperties}
    >
      <span className="home-rank-badge" aria-hidden>
        {isTop ? <Trophy className="h-4 w-4" fill="currentColor" aria-hidden /> : country.rank}
      </span>
      <span className="sr-only">#{country.rank}</span>
      <span className="home-rank-flag">
        <FlagImage flagCode={country.flagCode} size={48} />
      </span>
      <span className="home-rank-text">
        <span className="home-rank-name">{getCountryName(country.flagCode, lang)}</span>
        <span className="home-rank-users">
          {t("landing.leaderboard.active_users", {
            count: formatNumber(country.users, lang, { notation: "compact", maximumFractionDigits: 1 }),
          })}
        </span>
      </span>
      <span className="home-rank-streak">
        <Flame className="h-3.5 w-3.5" aria-hidden />
        {formatNumber(country.totalStreaks, lang, { notation: "compact", maximumFractionDigits: 1 })}
      </span>
    </li>
  );
}

function mapPublicCountries(entries: CountryLeaderboardDTO[]): RankedCountry[] {
  return entries.slice(0, 5).map((entry, index) => {
    const code = (entry.flagCode || entry.countryCode || "xx").toLowerCase();
    return {
      rank: entry.rank || index + 1,
      flagCode: code,
      name: getCountryName(code),
      users: entry.userCount,
      totalStreaks: entry.totalStreak,
      color: RANK_COLORS[index] ?? RANK_COLORS[4],
    };
  });
}

export function LandingLeaderboard() {
  const { t } = useLang();
  const [countries, setCountries] = useState<RankedCountry[]>([]);
  const [loaded, setLoaded] = useState(false);
  const shot = appScreen("leaderboard");

  useEffect(() => {
    let cancelled = false;
    void fetch("/api/public/leaderboard/country")
      .then((res) => (res.ok ? res.json() : null))
      .then((body) => {
        if (cancelled) return;
        const rows = Array.isArray(body?.data?.leaderboard)
          ? (body.data.leaderboard as CountryLeaderboardDTO[])
          : [];
        setCountries(mapPublicCountries(rows));
        setLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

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
          <p className="home-leaderboard-note">{t("landing.leaderboard.live_note")}</p>
        </header>

        <div className="home-board-orbit">
          <div className="home-orbit-flags" aria-hidden>
            {ORBIT_FLAGS.map((flag) => (
              <span
                key={flag.flagCode}
                className="home-orbit-flag"
                style={{
                  left: flag.x,
                  top: flag.y,
                  width: flag.size,
                  height: flag.size,
                  animationDelay: `${flag.delay}s`,
                  animationDuration: `${flag.duration}s`,
                }}
              >
                <span className="home-orbit-flag-inner">
                  <FlagImage flagCode={flag.flagCode} size={20} />
                </span>
              </span>
            ))}
          </div>

          <div className="home-rank-card" data-tilt>
            <div className="home-rank-head">
              <span className="home-rank-head-title">
                <TrendingUp className="h-4 w-4" aria-hidden />
                {t("landing.leaderboard.top_countries")}
              </span>
              <span>{t("landing.leaderboard.total_streaks")}</span>
            </div>

            {loaded && countries.length === 0 && shot ? (
              // No members on the live board yet: a real screenshot of the app's board.
              <Image
                src={shot.src}
                alt={t(shot.altKey)}
                width={shot.width}
                height={shot.height}
                sizes="(min-width: 1024px) 24rem, 80vw"
                className="home-rank-shot"
              />
            ) : loaded && countries.length === 0 ? (
              <p className="home-rank-empty">{t("landing.leaderboard.empty")}</p>
            ) : (
              <ol className="home-rank-list">
                {countries.map((country) => (
                  <CountryRow key={`${country.flagCode}-${country.rank}`} country={country} />
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
