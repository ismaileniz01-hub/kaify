"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { canPlaySoundNow, playArrivalLand, playArrivalOpen, sfxEnabled } from "@/lib/sound/ui-sounds";

const STORAGE_KEY = "kaify-arrival-day";
/** The lights land about here; their bells ring with them. */
const LAND_MS = 520;
/** Lights circle once they have landed. */
const IDLE_MS = 950;
/** Without a tap, the portal opens on its own about here. */
const AUTO_OPEN_MS = 1600;
/** After the portal starts: home is revealed, then the intro unmounts. */
const REVEAL_AFTER_OPEN_MS = 640;
const DONE_AFTER_OPEN_MS = 1500;

type Phase = "enter" | "idle" | "open" | "done";
type Mode = "auto" | "tap";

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
 * The day's first open. Four coach lights fly in from the corners and ring a
 * bell each as they land, circle for a moment, then fold into Kai's ring,
 * and the ring opens like a portal onto the home screen with a warm chord.
 *
 * It plays on its own, sound and all, wherever sound may start without a tap
 * (the app: Capacitor allows it on iOS and Android). Only where it may not,
 * the lights keep circling and wait for a tap, which then opens the portal
 * with the sound. A tap also skips ahead at any time.
 */
export function ArrivalIntro({
  greeting,
  tapHint,
  onReveal,
}: {
  greeting: string;
  tapHint: string;
  onReveal: () => void;
}) {
  const [phase, setPhase] = useState<Phase>("enter");
  const [mode, setMode] = useState<Mode | null>(null);
  const phaseRef = useRef<Phase>("enter");
  const landedRef = useRef(false);
  const timers = useRef<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);

  const later = useCallback((fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  }, []);

  const moveTo = useCallback((next: Phase) => {
    phaseRef.current = next;
    setPhase(next);
  }, []);

  const open = useCallback(() => {
    if (phaseRef.current === "open" || phaseRef.current === "done") return;
    if (!landedRef.current) {
      landedRef.current = true;
      playArrivalLand(0.045);
    }
    playArrivalOpen();
    moveTo("open");
    later(onReveal, REVEAL_AFTER_OPEN_MS);
    later(() => moveTo("done"), DONE_AFTER_OPEN_MS);
  }, [later, moveTo, onReveal]);

  useEffect(() => {
    let alive = true;
    const started = performance.now();
    later(() => {
      if (phaseRef.current === "enter") moveTo("idle");
    }, IDLE_MS);
    // Sound first and without a tap where the device allows it; a tap only as the fallback.
    const decide = sfxEnabled() ? canPlaySoundNow() : Promise.resolve(true);
    void decide.then((auto) => {
      if (!alive) return;
      setMode(auto ? "auto" : "tap");
      if (!auto) return;
      const elapsed = performance.now() - started;
      later(() => {
        if (landedRef.current || phaseRef.current === "open" || phaseRef.current === "done") return;
        landedRef.current = true;
        playArrivalLand();
      }, Math.max(0, LAND_MS - elapsed));
      later(open, Math.max(0, AUTO_OPEN_MS - elapsed));
    });
    const pending = timers.current;
    return () => {
      alive = false;
      pending.forEach((id) => window.clearTimeout(id));
      pending.length = 0;
    };
  }, [later, moveTo, open]);

  const waiting = mode === "tap" && (phase === "enter" || phase === "idle");
  useEffect(() => {
    if (waiting) rootRef.current?.focus();
  }, [waiting]);

  if (phase === "done" || typeof document === "undefined") return null;

  // Rendered into <body>: the home shell is transformed, which would trap a
  // fixed overlay inside it and under the bottom nav.
  return createPortal(
    <>
      <div
        ref={rootRef}
        className="arrival"
        data-phase={phase}
        data-mode={mode ?? "auto"}
        onPointerDown={open}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") {
            event.preventDefault();
            open();
          }
        }}
        role={waiting ? "button" : undefined}
        tabIndex={waiting ? 0 : -1}
        aria-label={waiting ? tapHint : undefined}
        aria-hidden={waiting ? undefined : true}
      >
        <div className="arrival__stage">
          <span className="arrival__bloom" />
          <span className="arrival__ring" />
          <span className="arrival__spin">
            <span className="arrival__light" data-coach="alex" />
            <span className="arrival__light" data-coach="maya" />
            <span className="arrival__light" data-coach="leo" />
            <span className="arrival__light" data-coach="kai" />
          </span>
        </div>
        <p className="arrival__greeting">{greeting}</p>
        <p className="arrival__hint">
          <span className="arrival__tap" aria-hidden />
          {tapHint}
        </p>
      </div>
      <span className="arrival-portal" data-on={phase === "open" ? "" : undefined} aria-hidden />
    </>,
    document.body,
  );
}
