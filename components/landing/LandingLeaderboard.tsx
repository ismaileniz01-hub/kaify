"use client";

import { useEffect, useMemo, useState, type CSSProperties } from "react";
import { Flame, Trophy } from "lucide-react";
import { FlagImage } from "@/components/FlagImage";
import { useTweenedNumber } from "@/components/app-ui/Figure";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { getCountryName } from "@/lib/country-names";
import { useOnScreen, type ScreenState } from "./use-on-screen";

/** A fixed example, labelled as one on the page. The real ranking is in the app. */
const START = [
  { flagCode: "us", total: 4820 },
  { flagCode: "tr", total: 4310 },
  { flagCode: "de", total: 3260 },
  { flagCode: "pl", total: 2140 },
  { flagCode: "gb", total: 1790 },
] as const;
type FlagCode = (typeof START)[number]["flagCode"];

/** The example race: who gains how much, step by step. Countries overtake on the way. */
const RACE: readonly Partial<Record<FlagCode, number>>[] = [
  { tr: 340, gb: 260 },
  { tr: 290, pl: 60 },
  { gb: 310, de: 180 },
  { us: 270 },
  { de: 240, tr: 120 },
  { tr: 230 },
  { pl: 330, us: 90 },
  { gb: 260, de: 210 },
  { us: 60, tr: 180 },
];
const FIRST_STEP_MS = 1900;
const STEP_MS = 1500;

/** The race runs while the card is on screen and starts over on the next visit. */
function useRace(state: ScreenState) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (state !== "play") {
      setStep(0);
      return;
    }
    // One step past the last one, so no row stays lit when the race is over.
    if (step > RACE.length) return;
    const timer = window.setTimeout(() => setStep(step + 1), step === 0 ? FIRST_STEP_MS : STEP_MS);
    return () => window.clearTimeout(timer);
  }, [state, step]);

  return useMemo(() => {
    const totals = START.map(
      ({ flagCode, total }) => total + RACE.slice(0, step).reduce((sum, gains) => sum + (gains[flagCode] ?? 0), 0),
    );
    const best = Math.max(...totals);
    return START.map(({ flagCode }, i) => ({
      flagCode,
      total: totals[i],
      rank: 1 + totals.filter((other) => other > totals[i]).length,
      share: totals[i] / best,
      gain: RACE[step - 1]?.[flagCode] ?? 0,
      step,
    }));
  }, [step]);
}

function CountryRow({
  country,
  index,
  state,
}: {
  country: ReturnType<typeof useRace>[number];
  index: number;
  state: ScreenState;
}) {
  const { lang } = useLang();
  const { rank, flagCode, total, share, gain, step } = country;
  const shown = useTweenedNumber(state === "wait" ? null : total);

  return (
    <li
      className="home-rank-row"
      data-rank={rank}
      data-gain={gain > 0}
      style={{ "--move": rank - 1 - index, "--i": index } as CSSProperties}
    >
      <span className="home-rank-badge" aria-hidden>
        {rank <= 3 ? <Trophy className="h-4 w-4" fill="currentColor" /> : rank}
      </span>
      <span className="sr-only">#{rank}</span>
      <span className="home-rank-flag">
        <FlagImage flagCode={flagCode} size={48} />
      </span>
      <span className="home-rank-text">
        {/* The server knows country names that some browsers do not. */}
        <span className="home-rank-name" suppressHydrationWarning>
          {getCountryName(flagCode, lang)}
        </span>
        <span className="home-rank-bar" aria-hidden>
          <span style={{ "--share": share } as CSSProperties} />
        </span>
      </span>
      <span className="home-rank-streak">
        {gain > 0 ? (
          <span key={step} className="home-rank-gain" aria-hidden>
            +{formatNumber(gain, lang)}
          </span>
        ) : null}
        <Flame className="h-3.5 w-3.5" aria-hidden />
        {formatNumber(Math.round(shown ?? 0), lang)}
      </span>
    </li>
  );
}

export function LandingLeaderboard() {
  const { t } = useLang();
  const { ref, state } = useOnScreen<HTMLOListElement>(0.4);
  const countries = useRace(state);

  return (
    <section id="leaderboard" className="home-section home-leaderboard" aria-labelledby="home-leaderboard-title">
      <div className="landing-container home-leaderboard-grid">
        <header className="home-head" data-reveal style={{ "--label-color": "#ffc861" } as CSSProperties}>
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

            <ol ref={ref} className="home-rank-list" data-state={state}>
              {countries.map((country, index) => (
                <CountryRow key={country.flagCode} country={country} index={index} state={state} />
              ))}
            </ol>
            <p className="home-rank-example">{t("landing.leaderboard.example")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
