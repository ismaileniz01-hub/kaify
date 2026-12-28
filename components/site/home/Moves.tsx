"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { FILM_CREDITS } from "@/lib/exercise-films";
import { useLang } from "../texts";

/** Exercise names stay English in every language, as in the app and in most gyms. */
const MOVES = [
  ["squat", "Barbell Squat", "legs"],
  ["pull-up", "Pull-Up", "back"],
  ["incline-dumbbell-press", "Incline Dumbbell Press", "chest"],
  ["overhead-press", "Overhead Press", "shoulders"],
  ["deadlift", "Deadlift", "back"],
  ["hanging-leg-raise", "Hanging Leg Raise", "core"],
  ["lunge", "Lunge", "legs"],
  ["barbell-curl", "Barbell Curl", "arms"],
  ["lat-pulldown", "Lat Pulldown", "back"],
  ["cable-crossover", "Cable Crossover", "chest"],
  ["dips", "Dips", "arms"],
  ["push-up", "Push-ups", "chest"],
] as const;

/**
 * Clips from the 3D films. They load and play only while they are on screen,
 * and stand still for visitors who asked their device for less motion.
 */
export function Moves() {
  const { t } = useLang();
  const wall = useRef<HTMLUListElement>(null);
  const [playing, setPlaying] = useState(true);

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
    <section id="moves" className="s-section s-moves">
      <div className="s-wrap s-moves__head">
        <div className="s-head">
          <h2 className="s-h2">{t("site.moves.title")}</h2>
          <p className="s-lead">{t("site.moves.body")}</p>
        </div>
        <button type="button" className="s-btn s-btn--quiet s-btn--small" onClick={() => setPlaying((now) => !now)}>
          {playing ? <Pause size={18} aria-hidden /> : <Play size={18} aria-hidden />}
          {t(playing ? "site.moves.pause" : "site.moves.play")}
        </button>
      </div>

      <ul ref={wall} className="s-moves__wall" tabIndex={0} aria-label={t("site.moves.title")}>
        {MOVES.map(([id, name, group]) => (
          <li key={id}>
            <video
              src={`/site/moves/${id}.mp4`}
              poster={`/site/moves/${id}.webp`}
              width={540}
              height={720}
              muted
              loop
              playsInline
              preload="none"
              aria-hidden
            />
            <span lang="en">{name}</span>
            <small>{t(`site.moves.${group}`)}</small>
          </li>
        ))}
      </ul>

      <div className="s-wrap s-moves__notes">
        <p className="s-small">{t("site.moves.films")}</p>
        <details className="s-small">
          <summary>{t("site.moves.credits")}</summary>
          <p lang="en">{FILM_CREDITS}</p>
        </details>
      </div>
    </section>
  );
}
