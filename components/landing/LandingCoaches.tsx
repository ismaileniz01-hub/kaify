"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useLang } from "@/lib/lang-context";
import { COACH_ROSTER } from "./coach-roster";
import { announceCoach, onCoachRequest } from "./coach-events";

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

/** One look along the line when the section arrives: each coach lights up in turn. */
const SWEEP_START_MS = 500;
const SWEEP_STEP_MS = 650;

/** Where a coach stands: in the line, picked, beside the picked one, or away. */
function placeOf(index: number, picked: number | null, count: number) {
  if (picked === null) return "line";
  if (index === picked) return "picked";
  if (index === (picked + 1) % count) return "next";
  if (index === (picked + count - 1) % count) return "prev";
  return "away";
}

/**
 * The four coaches stand in a line. A tap sends one to the left, with the name
 * behind it, and opens what that coach does on the right.
 */
export function LandingCoaches() {
  const { t } = useLang();
  const stageRef = useRef<HTMLDivElement>(null);
  const touched = useRef(false);
  const [picked, setPicked] = useState<number | null>(null);
  const [lit, setLit] = useState<number | null>(null);
  const shown = picked ?? lit;
  const color = shown === null ? "#b48cff" : COACH_ROSTER[shown].color;

  const pick = useCallback((index: number | null) => {
    touched.current = true;
    setLit(null);
    setPicked(index);
  }, []);

  useEffect(() => {
    if (shown !== null) announceCoach(shown, COACH_ROSTER[shown].color);
  }, [shown]);

  // A tap on a hero chip opens that coach here.
  useEffect(() => onCoachRequest(pick), [pick]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    const timers: number[] = [];
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        observer.disconnect();
        for (let i = 0; i <= COACH_ROSTER.length; i += 1) {
          timers.push(
            window.setTimeout(
              () => {
                if (!touched.current) setLit(i < COACH_ROSTER.length ? i : null);
              },
              SWEEP_START_MS + i * SWEEP_STEP_MS,
            ),
          );
        }
      },
      { threshold: 0.6 },
    );
    observer.observe(stage);
    return () => {
      observer.disconnect();
      timers.forEach((timer) => window.clearTimeout(timer));
    };
  }, []);

  const light = (index: number | null) => {
    touched.current = true;
    setLit(index);
  };

  return (
    <section
      id="coaches"
      className="home-section home-coaches"
      aria-labelledby="home-coaches-title"
      style={{ "--coach": color } as React.CSSProperties}
      onKeyDown={(event) => {
        if (event.key === "Escape") pick(null);
      }}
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
          <div ref={stageRef} className="home-cast-stage" data-lit={lit !== null}>
            <p className="home-cast-word home-cast-word--team" aria-hidden>
              {LETTERS.map((letter) => (
                <span
                  key={letter.text}
                  data-on={lit === letter.coach}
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
                data-on={i === lit}
                aria-pressed={i === picked}
                aria-controls={`home-cast-${coach.id}`}
                style={{ "--c": coach.color, "--slot": i } as React.CSSProperties}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse" && picked === null) light(i);
                }}
                onPointerLeave={(event) => {
                  if (event.pointerType === "mouse") light(null);
                }}
                onClick={() => pick(i === picked ? null : i)}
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

          {picked === null ? <p className="home-cast-hint">{t("landing.coaches.pick")}</p> : null}

          <div className="home-cast-info">
            {COACH_ROSTER.map((coach, i) => (
              <div
                key={coach.id}
                id={`home-cast-${coach.id}`}
                className="home-cast-panel"
                hidden={i !== picked}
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

            {picked !== null ? (
              <div className="home-cast-switch">
                {COACH_ROSTER.map((coach, i) => (
                  <button
                    key={coach.id}
                    type="button"
                    className="home-cast-face"
                    aria-label={coach.name}
                    aria-pressed={i === picked}
                    style={{ "--coach": coach.color } as React.CSSProperties}
                    onClick={() => pick(i)}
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
                  </button>
                ))}
                <button type="button" className="home-cast-all" onClick={() => pick(null)}>
                  {t("landing.coaches.all")}
                </button>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
