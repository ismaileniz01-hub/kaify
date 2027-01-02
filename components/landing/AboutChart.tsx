"use client";

import Image from "next/image";
import { useEffect, useRef, useState } from "react";
import { useLang } from "@/lib/lang-context";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { COACH_ROSTER } from "./coach-roster";

/** Where each coach stands on the line, in percent of the drawing. */
const STOPS = [
  { id: "alex", x: 6, y: 69 },
  { id: "maya", x: 23, y: 49 },
  { id: "leo", x: 64, y: 28 },
  { id: "kai", x: 93, y: 3 },
] as const;

const LINE =
  "M0 98 C2 88 4 75 6 69 C9 58 15 52 23 49 C30 47 34 51 41 50 C48 49 54 46 58 41 C61 37 62 33 64 28 C67 18 70 9 78 6 C84 4 88 3 100 2";

/**
 * A line that climbs past the four coaches. It is a picture of the idea, not a
 * measurement, so it has no numbers and is hidden from screen readers.
 */
export function AboutChart() {
  const { t } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"still" | "wait" | "draw">("still");

  useEffect(() => {
    const node = ref.current;
    if (!node || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    setState("wait");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return;
        setState("draw");
        observer.disconnect();
      },
      { threshold: 0.35 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  return (
    <div ref={ref} className="home-climb" data-state={state} aria-hidden>
      <svg className="home-climb-svg" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <linearGradient id="home-climb-line" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#ff5c61" />
            <stop offset="0.3" stopColor="#3ddc97" />
            <stop offset="0.65" stopColor="#5aa9ff" />
            <stop offset="1" stopColor="#b48cff" />
          </linearGradient>
          <linearGradient id="home-climb-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#7a48ee" stopOpacity="0.22" />
            <stop offset="1" stopColor="#7a48ee" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[25, 50, 75].map((y) => (
          <line key={y} className="home-climb-grid" x1="0" x2="100" y1={y} y2={y} />
        ))}
        <path className="home-climb-area" d={`${LINE} L100 100 L0 100 Z`} fill="url(#home-climb-area)" />
        <path className="home-climb-line" d={LINE} stroke="url(#home-climb-line)" />
      </svg>
      {STOPS.map((stop, index) => {
        const coach = COACH_ROSTER.find((entry) => entry.id === stop.id)!;
        return (
          <span
            key={stop.id}
            className={`home-climb-stop home-climb-stop--${stop.id}`}
            style={
              {
                left: `${stop.x}%`,
                top: `${stop.y}%`,
                "--coach": coach.color,
                "--i": index,
              } as React.CSSProperties
            }
          >
            <span className="home-face">
              <Image
                src={publicAssetUrl(coach.face)}
                alt=""
                width={96}
                height={96}
                style={{ objectPosition: coach.facePosition }}
                data-cropped={coach.faceIsCropped}
              />
            </span>
            <span className="home-climb-text">
              <b>{coach.name}</b>
              {t(`landing.about.climb.${stop.id}`)}
            </span>
          </span>
        );
      })}
    </div>
  );
}
