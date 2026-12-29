"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FILM_CREDITS } from "@/lib/exercise-films";
import { useLang } from "@/lib/lang-context";

/** Exercise names stay English in every language, as in the app and in most gyms. */
const MOVES = [
  ["squat", "Barbell Squat"],
  ["pull-up", "Pull-Up"],
  ["incline-dumbbell-press", "Incline Dumbbell Press"],
  ["overhead-press", "Overhead Press"],
  ["deadlift", "Deadlift"],
  ["lat-pulldown", "Lat Pulldown"],
] as const;

/**
 * Clips from the 3D films. They load and play only while they are on screen,
 * and stand still for visitors who asked their device for less motion.
 */
export function LandingMoves() {
  const { t } = useLang();
  const wall = useRef<HTMLUListElement>(null);
  const [playing, setPlaying] = useState(true);
  // Browsers fetch every poster at once, even far below: six pictures would
  // travel before the first screen is ready. They come one screen ahead.
  const [near, setNear] = useState(false);

  useEffect(() => {
    if (!wall.current) return;
    const coming = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setNear(true);
        coming.disconnect();
      },
      { rootMargin: "1200px 0px" },
    );
    coming.observe(wall.current);
    return () => coming.disconnect();
  }, []);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) setPlaying(false);
  }, []);

  useEffect(() => {
    const videos = wall.current?.querySelectorAll("video");
    if (!videos) return;
    if (!playing) {
      videos.forEach((video) => video.pause());
      return;
    }
    const seen = new IntersectionObserver(
      (entries) => {
        for (const { target, isIntersecting } of entries) {
          const video = target as HTMLVideoElement;
          // Rejected when the browser saves battery: the still picture stays.
          if (isIntersecting) void video.play().catch(() => undefined);
          else video.pause();
        }
      },
      { threshold: 0.25 },
    );
    videos.forEach((video) => seen.observe(video));
    return () => seen.disconnect();
  }, [playing]);

  return (
    <section id="moves" className="home-section home-moves" aria-labelledby="home-moves-title">
      <div className="landing-container">
        <header className="home-head" data-reveal style={{ "--label-color": "#ff9a9e" } as React.CSSProperties}>
          <p className="landing-label">{t("landing.moves.eyebrow")}</p>
          <h2 id="home-moves-title" className="landing-display home-h2">
            {t("landing.moves.headline")}{" "}
            <span className="home-h2-soft">{t("landing.moves.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.moves.description")}</p>
        </header>

        <ul ref={wall} className="home-moves-wall" tabIndex={0} aria-label={t("landing.moves.eyebrow")}>
          {MOVES.map(([id, name]) => (
            <li key={id} className="home-move">
              <video
                src={`/marketing/moves/${id}.mp4`}
                poster={near ? `/marketing/moves/${id}.webp` : undefined}
                width={540}
                height={720}
                muted
                loop
                playsInline
                preload="none"
                aria-hidden
              />
              <span lang="en">{name}</span>
            </li>
          ))}
        </ul>

        <div className="home-moves-foot">
          <button type="button" className="landing-btn landing-btn--ghost" onClick={() => setPlaying((now) => !now)}>
            {playing ? <Pause className="h-4 w-4" aria-hidden /> : <Play className="h-4 w-4" aria-hidden />}
            {t(playing ? "landing.moves.pause" : "landing.moves.play")}
          </button>
          <p className="home-demo-note">{t("landing.moves.note")}</p>
          <details className="home-demo-note">
            <summary>{t("landing.moves.credits")}</summary>
            <p lang="en">{FILM_CREDITS}</p>
          </details>
        </div>
      </div>
    </section>
  );
}
