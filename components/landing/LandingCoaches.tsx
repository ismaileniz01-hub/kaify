"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { Pause, Play } from "lucide-react";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useLang } from "@/lib/lang-context";
import { COACH_ROSTER } from "./coach-roster";
import { announceCoach, onCoachRequest } from "./coach-events";
import { useOnScreen } from "./use-on-screen";

type CoachKey = "landing.coaches.alex.role";
const key = (id: string, field: string) => `landing.coaches.${id}.${field}` as CoachKey;

/** The word behind the team; each coach lights up a part of it. */
const LETTERS = [
  { text: "K", coach: 0 },
  { text: "A", coach: 1 },
  { text: "I", coach: 2 },
  { text: "F", coach: 3 },
  { text: "Y", coach: 3 },
] as const;

/** The whole team is seen first, then the coaches take turns. */
const LINE_UP_MS = 1500;

/** Where a coach stands: in the line, picked, beside the picked one, or away. */
function placeOf(index: number, picked: number | null, count: number) {
  if (picked === null) return "line";
  if (index === picked) return "picked";
  if (index === (picked + 1) % count) return "next";
  if (index === (picked + count - 1) % count) return "prev";
  return "away";
}

/**
 * The four coaches stand in a line. Then each takes a turn by itself: the coach
 * goes to the left, with the name behind it, and what that coach does opens on
 * the right. The turn lasts as long as the ring around the coach's face takes
 * to close (CSS), so it waits while the section is off screen or paused.
 */
export function LandingCoaches() {
  const { t } = useLang();
  const { ref: stageRef, state } = useOnScreen<HTMLDivElement>(0.45);
  const [picked, setPicked] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const color = picked === null ? "#b48cff" : COACH_ROSTER[picked].color;
  const next = useCallback(() => setPicked((now) => ((now ?? -1) + 1) % COACH_ROSTER.length), []);

  useEffect(() => {
    if (picked !== null) announceCoach(picked, COACH_ROSTER[picked].color);
  }, [picked]);

  // A tap on a hero chip opens that coach here.
  useEffect(() => onCoachRequest(setPicked), []);

  useEffect(() => {
    if (picked !== null) return;
    // Without motion nobody takes turns: the first coach is open, the faces change it.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPicked(0);
      return;
    }
    if (state !== "play") return;
    const timer = window.setTimeout(next, LINE_UP_MS);
    return () => window.clearTimeout(timer);
  }, [state, picked, next]);

  return (
    <section
      id="coaches"
      className="home-section home-coaches"
      aria-labelledby="home-coaches-title"
      style={{ "--coach": color } as React.CSSProperties}
    >
      <div className="home-coaches-ambient" aria-hidden />
      <div className="landing-container">
        <header className="home-head" data-reveal>
          <p className="landing-label">{t("landing.coaches.eyebrow")}</p>
          <h2 id="home-coaches-title" className="landing-display home-h2">
            {t("landing.coaches.headline")}{" "}
            <span className="home-h2-soft">{t("landing.coaches.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.coaches.intro")}</p>
        </header>

        <div className="home-cast" data-open={picked !== null}>
          <div ref={stageRef} className="home-cast-stage">
            <p className="home-cast-word home-cast-word--team" aria-hidden>
              {LETTERS.map((letter) => (
                <span
                  key={letter.text}
                  style={{ "--c": COACH_ROSTER[letter.coach].color } as React.CSSProperties}
                >
                  {letter.text}
                </span>
              ))}
            </p>
            {COACH_ROSTER.map((coach, i) => (
              <p
                key={coach.id}
                className="home-cast-word home-cast-word--name"
                data-on={i === picked}
                style={{ "--c": coach.color } as React.CSSProperties}
                aria-hidden
              >
                {coach.name}
              </p>
            ))}

            {COACH_ROSTER.map((coach, i) => (
              <button
                key={coach.id}
                type="button"
                className="home-cast-coach"
                data-place={placeOf(i, picked, COACH_ROSTER.length)}
                aria-pressed={i === picked}
                aria-controls={`home-cast-${coach.id}`}
                style={{ "--c": coach.color, "--slot": i } as React.CSSProperties}
                onClick={() => setPicked(i)}
              >
                <Image
                  src={publicAssetUrl(coach.figure)}
                  alt=""
                  width={512}
                  height={512}
                  sizes="(min-width: 1024px) 34rem, 60vw"
                  className="home-cast-img"
                  draggable={false}
                />
                <span className="home-cast-hit" />
                <span className="home-cast-tag">
                  <b>{coach.name}</b>
                  <span>{t(key(coach.id, "role"))}</span>
                </span>
              </button>
            ))}
          </div>

          <div className="home-cast-info">
            <div className="home-cast-panels">
            {COACH_ROSTER.map((coach, i) => (
              <div
                key={coach.id}
                id={`home-cast-${coach.id}`}
                className="home-cast-panel"
                data-on={i === picked}
                style={{ "--c": coach.color } as React.CSSProperties}
              >
                <div className="home-cast-head">
                  <p className="home-cast-role">{t(key(coach.id, "role"))}</p>
                  <h3 className="landing-display home-coach-heading">{t(key(coach.id, "heading"))}</h3>
                </div>
                <p className="home-coach-desc">{t(key(coach.id, "desc"))}</p>
                <div className="home-chat" role="group" aria-label={coach.name}>
                  <span className="home-typing" aria-hidden>
                    <span />
                    <span />
                    <span />
                  </span>
                  <p className="home-bubble home-bubble--coach">{t(key(coach.id, "quote"))}</p>
                  <p className="home-bubble home-bubble--you">{t(key(coach.id, "reply"))}</p>
                </div>
              </div>
            ))}
            </div>

            <div className="home-cast-switch" data-running={state === "play" && !paused}>
                {COACH_ROSTER.map((coach, i) => (
                  <button
                    key={coach.id}
                    type="button"
                    className="home-cast-face"
                    aria-label={coach.name}
                    aria-pressed={i === picked}
                    style={{ "--coach": coach.color } as React.CSSProperties}
                    onClick={() => setPicked(i)}
                  >
                    <span className="home-face">
                      <Image
                        src={publicAssetUrl(coach.face)}
                        alt=""
                        width={96}
                        height={96}
                        data-cropped={coach.faceIsCropped}
                        style={{ objectPosition: coach.facePosition }}
                      />
                    </span>
                    {i === picked ? (
                      <svg className="home-cast-ring" viewBox="0 0 40 40" aria-hidden>
                        <circle cx="20" cy="20" r="18.5" pathLength={1} onAnimationEnd={next} />
                      </svg>
                    ) : null}
                  </button>
                ))}
                {state === "still" ? null : (
                  <button
                    type="button"
                    className="home-cast-pause"
                    aria-label={t(paused ? "landing.coaches.play" : "landing.coaches.pause")}
                    onClick={() => setPaused(!paused)}
                  >
                    {paused ? <Play className="h-4 w-4" aria-hidden /> : <Pause className="h-4 w-4" aria-hidden />}
                  </button>
                )}
              </div>
          </div>
        </div>
      </div>
    </section>
  );
}
