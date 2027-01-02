"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { MegaphoneOff } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { useOnScreen } from "./use-on-screen";

/** The one-line promise, beside prices and buttons. There is no ad code in the app. */
export function NoAdsBadge({ className = "", style }: { className?: string; style?: CSSProperties }) {
  const { t } = useLang();
  return (
    <p className={`no-ads-badge ${className}`.trim()} style={style}>
      <MegaphoneOff className="h-4 w-4" aria-hidden />
      {t("landing.noads.badge")}
    </p>
  );
}

const TILES = 6;
const FIRST_MS = 700;
const STEP_MS = 330;

/** Ads fly off one by one while the number counts them down to zero. */
export function LandingNoAds() {
  const { t } = useLang();
  const { ref, state } = useOnScreen<HTMLDivElement>(0.45);
  const [left, setLeft] = useState(0);

  useEffect(() => {
    if (state === "still") return;
    setLeft(TILES);
    if (state !== "play") return;
    let timer = 0;
    const next = (count: number) => {
      setLeft(count);
      if (count > 0) timer = window.setTimeout(() => next(count - 1), STEP_MS);
    };
    timer = window.setTimeout(() => next(TILES - 1), FIRST_MS);
    return () => window.clearTimeout(timer);
  }, [state]);

  return (
    <section id="no-ads" className="home-section home-noads" aria-labelledby="home-noads-title">
      <div className="landing-container">
        <div ref={ref} className="home-noads-panel" data-done={left === 0}>
          <div className="home-noads-stage" aria-hidden>
            {Array.from({ length: TILES }, (_, i) => (
              <span key={i} className={`home-noads-tile home-noads-tile--${i}`} data-gone={i >= left}>
                <b>{t("landing.noads.tile")}</b>
                <i />
                <i />
              </span>
            ))}
            <span key={left} className="landing-display home-noads-count">
              {left}
            </span>
          </div>
          <div className="home-noads-copy">
            <h2 id="home-noads-title" className="landing-display home-h2">
              {t("landing.noads.title")}
            </h2>
            <p className="landing-lead">{t("landing.noads.text")}</p>
            <p className="home-noads-why">{t("landing.noads.why")}</p>
          </div>
        </div>
      </div>
    </section>
  );
}
