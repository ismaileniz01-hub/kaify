"use client";

import { useLayoutEffect, useRef, useState } from "react";

type FigureProps = {
  value: number | null;
  /** Turns the (possibly mid-tween) number into text. */
  format: (n: number) => string;
  unit?: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
  /** Shown when the value is unknown. */
  empty?: string;
};

const TWEEN_MS = 520;
const COUNT_UP_MS = 1100;

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Tweens a number toward its value so figures count rather than jump. The
 * first known value counts up from zero (a one-off arrival, ease-out expo);
 * later changes glide from the old value.
 */
export function useTweenedNumber(target: number | null): number | null {
  const [shown, setShown] = useState(target);
  const fromRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);

  useLayoutEffect(() => {
    let from = fromRef.current;
    const first = from == null;
    if (target == null || prefersReducedMotion() || from === target) {
      fromRef.current = target;
      setShown(target);
      return;
    }
    if (first) {
      if (target === 0) {
        fromRef.current = 0;
        setShown(0);
        return;
      }
      from = 0;
      setShown(0);
    }
    const origin = from as number;
    const duration = first ? COUNT_UP_MS : TWEEN_MS;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = first ? (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)) : 1 - Math.pow(1 - t, 3);
      const next = origin + (target - origin) * eased;
      fromRef.current = next;
      setShown(next);
      if (t < 1) frameRef.current = requestAnimationFrame(step);
    };
    frameRef.current = requestAnimationFrame(step);
    return () => {
      if (frameRef.current != null) cancelAnimationFrame(frameRef.current);
    };
  }, [target]);

  return shown;
}

/** A number set in the figure face, with an optional quiet unit. */
export function Figure({ value, format, unit, size = "md", className = "", empty = "—" }: FigureProps) {
  const shown = useTweenedNumber(value);
  return (
    <span className={`ink-figure ink-figure--${size} ${className}`.trim()}>
      {shown == null ? empty : format(shown)}
      {unit && shown != null ? <span className="ink-unit">{unit}</span> : null}
    </span>
  );
}
