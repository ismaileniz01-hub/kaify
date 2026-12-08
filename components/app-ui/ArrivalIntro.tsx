"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "kaify-arrival-day";
const REVEAL_MS = 1050;
const DONE_MS = 1550;

function todayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${now.getMonth() + 1}-${now.getDate()}`;
}

/**
 * True once per calendar day per device, and never under reduced motion.
 * Reading it marks the day as seen, so the intro does not repeat.
 */
export function claimArrival(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    const today = todayKey();
    if (window.localStorage.getItem(STORAGE_KEY) === today) return false;
    window.localStorage.setItem(STORAGE_KEY, today);
    return true;
  } catch {
    return false;
  }
}

/**
 * The day's first open: four coach lights fly in from the corners, fold into
 * Kai's ring, and the ring blooms open onto the home screen. About 1.5s,
 * tap to skip; transform/opacity only; unmounts itself when done.
 */
export function ArrivalIntro({ greeting, onReveal }: { greeting: string; onReveal: () => void }) {
  const [phase, setPhase] = useState<"play" | "leave" | "done">("play");

  useEffect(() => {
    const reveal = window.setTimeout(() => {
      setPhase("leave");
      onReveal();
    }, REVEAL_MS);
    const done = window.setTimeout(() => setPhase("done"), DONE_MS);
    return () => {
      window.clearTimeout(reveal);
      window.clearTimeout(done);
    };
  }, [onReveal]);

  if (phase === "done") return null;

  const skip = () => {
    if (phase !== "play") return;
    setPhase("leave");
    onReveal();
  };

  return (
    <div className="arrival" data-phase={phase} onClick={skip} aria-hidden>
      <div className="arrival__stage">
        <span className="arrival__bloom" />
        <span className="arrival__ring" />
        <span className="arrival__light" data-coach="alex" />
        <span className="arrival__light" data-coach="maya" />
        <span className="arrival__light" data-coach="leo" />
        <span className="arrival__light" data-coach="kai" />
      </div>
      <p className="arrival__greeting">{greeting}</p>
    </div>
  );
}
