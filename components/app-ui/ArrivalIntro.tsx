"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type RefObject } from "react";
import { createPortal } from "react-dom";
import { canPlaySoundNow, playArrivalLand, playArrivalOpen, prepareSound, sfxEnabled } from "@/lib/sound/ui-sounds";
import { hapticImpact } from "@/lib/native/haptics";
import { KaifyEmblem } from "@/components/brand/KaifyMark";

/** sessionStorage: a fresh launch of the app starts with it empty. */
const STORAGE_KEY = "kaify-arrival-launch";
/** The lights land about here; their bells ring with them. */
const LAND_MS = 520;
/** Lights circle once they have landed. */
const IDLE_MS = 950;
/** Without a tap, the portal opens on its own about here, at the earliest. */
const AUTO_OPEN_MS = 1100;
/**
 * The intro covers loading: it keeps circling until home has its data, so
 * the portal opens onto a finished screen. This caps the wait on a slow
 * network; home then fills in behind as usual. Kept short: the intro must
 * never feel like a loading screen.
 */
export const MAX_WAIT_MS = 3500;
/** Where sound needs a tap, the intro waits this long for one once home is ready, then opens quietly. */
const TAP_GRACE_MS = 500;
/** After the portal starts: home is revealed, then the intro unmounts. */
const REVEAL_AFTER_OPEN_MS = 640;
const DONE_AFTER_OPEN_MS = 1500;

type Phase = "enter" | "idle" | "open" | "done";
type Mode = "auto" | "tap";

/**
 * True once each time the app is opened, and never under reduced motion.
 * Reading it marks this launch as seen, so going back to home does not
 * replay it. (In a browser, each new tab counts as an opening.)
 */
export function claimArrival(): boolean {
  if (typeof window === "undefined") return false;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
  try {
    if (window.sessionStorage.getItem(STORAGE_KEY)) return false;
    window.sessionStorage.setItem(STORAGE_KEY, "1");
    return true;
  } catch {
    return false;
  }
}

const COACHES = ["alex", "maya", "leo", "kai"] as const;
const BRAND = Array.from("KAIFY");
const GLYPHS = "ABCDEFGHJKLMNPRSTUVWXYZ0123456789#%&+<>/";
/** The name decodes from glyphs as the lights lock on. */
const DECODE_AT_MS = 480;
const DECODE_MS = 620;

/**
 * The greeting resolving left to right out of random glyphs, like a readout
 * coming online. Spaces and punctuation stay put so the line keeps its shape.
 * It writes the text straight into the element: re-rendering the intro every
 * few frames would cost the phone main-thread time mid-animation.
 */
function useDecodedText(ref: RefObject<HTMLElement | null>, text: string, startMs: number, durationMs: number): void {
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const letter = /[\p{L}\p{N}]/u;
    const chars = Array.from(text);
    el.textContent = chars.map((ch) => (letter.test(ch) ? "\u00a0" : ch)).join("");
    let frame = 0;
    let last = 0;
    const begin = performance.now() + startMs;
    const tick = (now: number) => {
      const k = (now - begin) / durationMs;
      if (k >= 1) {
        el.textContent = text;
        return;
      }
      if (k >= 0 && now - last > 45) {
        last = now;
        const solved = Math.floor(k * chars.length);
        el.textContent = chars
          .map((ch, i) => (i < solved || !letter.test(ch) ? ch : GLYPHS[Math.floor(Math.random() * GLYPHS.length)]))
          .join("");
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [ref, text, startMs, durationMs]);
}

/** How far the portal's hole must grow (from 40px) to clear the screen's corners. */
function irisEnd(): number {
  if (typeof window === "undefined") return 18;
  return (0.75 * Math.max(window.innerWidth, window.innerHeight)) / 40;
}

/**
 * Opening the app, as a system coming online. Four coach lights streak
 * in from the corners and lock on with a target bracket and a digital blip
 * each, a HUD ring draws itself around them and the name decodes. Then the
 * lights spiral into one core, a flare cuts across, and the core opens like
 * a warp portal onto home over a charged riser, a low boom and a wide chord.
 *
 * It also covers loading: the app fetches home while the lights circle, and
 * the portal opens only once home is ready (capped at MAX_WAIT_MS), so it
 * opens onto a finished screen, never a loading one.
 *
 * It plays on its own, sound and all, wherever sound may start without a tap
 * (the app: Capacitor allows it on iOS and Android). Only where it may not,
 * the lights wait briefly for a tap, which opens the portal with the sound;
 * without one it opens quietly. A tap also skips ahead at any time.
 */
export function ArrivalIntro({
  greeting,
  tapHint,
  onReveal,
  ready = true,
}: {
  greeting: string;
  tapHint: string;
  onReveal: () => void;
  /** Home has what it needs to show (session, today's figures). */
  ready?: boolean;
}) {
  const [phase, setPhase] = useState<Phase>("enter");
  const [mode, setMode] = useState<Mode | null>(null);
  const phaseRef = useRef<Phase>("enter");
  const landedRef = useRef(false);
  const timers = useRef<number[]>([]);
  const rootRef = useRef<HTMLDivElement>(null);
  const greetingRef = useRef<HTMLParagraphElement>(null);
  useDecodedText(greetingRef, greeting, DECODE_AT_MS, DECODE_MS);
  const [scale] = useState(irisEnd);
  const scaleStyle = { "--iris-end": scale } as CSSProperties;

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
    void hapticImpact("medium").catch(() => undefined);
    moveTo("open");
    later(onReveal, REVEAL_AFTER_OPEN_MS);
    later(() => moveTo("done"), DONE_AFTER_OPEN_MS);
  }, [later, moveTo, onReveal]);

  // The portal opens once both hold: the minimum show time has passed and
  // home is ready (or the wait hit its cap). Refs, so the timers set up once
  // at mount always see the latest readiness.
  const readyRef = useRef(ready);
  const minShownRef = useRef(false);
  const modeRef = useRef<Mode | null>(null);
  const tryOpenRef = useRef<() => void>(() => undefined);
  tryOpenRef.current = () => {
    if (!minShownRef.current || !readyRef.current) return;
    if (modeRef.current === "auto") open();
    else if (modeRef.current === "tap") later(open, TAP_GRACE_MS);
  };
  useEffect(() => {
    readyRef.current = ready;
    if (ready) tryOpenRef.current();
  }, [ready]);

  useEffect(() => {
    let alive = true;
    const started = performance.now();
    later(() => {
      if (phaseRef.current === "enter") moveTo("idle");
    }, IDLE_MS);
    // Loading must never hold the user here for long.
    later(() => {
      readyRef.current = true;
      minShownRef.current = true;
      tryOpenRef.current();
    }, MAX_WAIT_MS);
    // Sound first and without a tap where the device allows it; a tap only as the fallback.
    const decide = sfxEnabled() ? canPlaySoundNow().then((ok) => (prepareSound(), ok)) : Promise.resolve(true);
    void decide.then((auto) => {
      if (!alive) return;
      modeRef.current = auto ? "auto" : "tap";
      setMode(modeRef.current);
      const elapsed = performance.now() - started;
      if (auto) {
        later(() => {
          if (landedRef.current || phaseRef.current === "open" || phaseRef.current === "done") return;
          landedRef.current = true;
          playArrivalLand();
          void hapticImpact("light").catch(() => undefined);
        }, Math.max(0, LAND_MS - elapsed));
      }
      later(() => {
        minShownRef.current = true;
        tryOpenRef.current();
      }, Math.max(0, AUTO_OPEN_MS - elapsed));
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
        style={scaleStyle}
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
        <span className="arrival__veil" />
        <span className="arrival__iris" />
        <span className="arrival__grid" />
        <span className="arrival__scan" />
        <span className="arrival__dust" />
        {/* The site's own wordmark (emblem, KAIFY, AI), brought online with
            the lights: the dots pop in, each letter rises out of a blur and
            AI fades in, then a soft light sweep crosses it. */}
        <p className="arrival__brand" aria-hidden>
          <KaifyEmblem size="1.45em" className="arrival__emblem" />
          <span className="arrival__name">
            <b className="arrival__word">
              {BRAND.map((letter, i) => (
                <span key={i} className="arrival__letter" style={{ "--i": i } as CSSProperties}>
                  {letter}
                </span>
              ))}
            </b>
            <em className="arrival__ai">AI</em>
          </span>
        </p>
        <div className="arrival__stage">
          <span className="arrival__bloom" />
          {/* Three separate layers so each ring turns on the GPU. */}
          <svg className="arrival__hud arrival__hud-outer" viewBox="0 0 200 200" focusable="false">
            <circle cx="100" cy="100" r="94" pathLength={100} />
            {[0, 90, 180, 270].map((deg) => (
              <line key={deg} x1="100" y1="2" x2="100" y2="10" transform={`rotate(${deg} 100 100)`} />
            ))}
          </svg>
          <svg className="arrival__hud arrival__hud-arcs" viewBox="0 0 200 200" focusable="false">
            <circle cx="100" cy="100" r="80" pathLength={100} />
          </svg>
          <svg className="arrival__hud arrival__hud-inner" viewBox="0 0 200 200" focusable="false">
            <circle cx="100" cy="100" r="54" />
          </svg>
          <span className="arrival__ring" />
          <span className="arrival__core" />
          <span className="arrival__spin">
            {COACHES.map((coach) => (
              <span key={coach} className="arrival__light" data-coach={coach}>
                <i className="arrival__trail" />
                <i className="arrival__lock" />
              </span>
            ))}
          </span>
        </div>
        <span className="arrival__flare" />
        <p ref={greetingRef} className="arrival__greeting" />
        <p className="arrival__hint">
          <span className="arrival__tap" aria-hidden />
          {tapHint}
        </p>
      </div>
      <span className="arrival-warp" style={scaleStyle} data-on={phase === "open" ? "" : undefined} aria-hidden />
      <span className="arrival-portal" style={scaleStyle} data-on={phase === "open" ? "" : undefined} aria-hidden />
    </>,
    document.body,
  );
}
