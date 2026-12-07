"use client";

import { useEffect, useRef, useState } from "react";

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

function prefersReducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * Tweens a number toward its new value (ease-out), so figures count rather
 * than jump. The first paint shows the real value: no count-up on load.
 */
export function useTweenedNumber(target: number | null): number | null {
  const [shown, setShown] = useState(target);
  const fromRef = useRef(target);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const from = fromRef.current;
    if (target == null || from == null || from === target || prefersReducedMotion()) {
      fromRef.current = target;
      setShown(target);
      return;
    }
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / TWEEN_MS);
      const eased = 1 - Math.pow(1 - t, 3);
      const next = from + (target - from) * eased;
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
