"use client";

import { useEffect, useRef, useState } from "react";
import { Minus, Plus } from "lucide-react";
import { Ring } from "@/components/app-ui/Ring";
import type { FormText } from "@/lib/form-coach/load-text";

const SOON = 10;

/** Counts down to `until`. Works with the clock, so it stays right when the phone was asleep. */
export function useCountdown(until: number | null, onSoon: () => void, onEnd: () => void): number {
  const [left, setLeft] = useState(0);
  const handlers = useRef({ onSoon, onEnd });
  useEffect(() => {
    handlers.current = { onSoon, onEnd };
  });
  useEffect(() => {
    if (until === null) return;
    const read = () => Math.max(0, Math.ceil((until - Date.now()) / 1000));
    let before = read();
    setLeft(before);
    const id = setInterval(() => {
      const now = read();
      setLeft(now);
      if (now <= SOON && before > SOON) handlers.current.onSoon();
      if (now === 0) {
        clearInterval(id);
        handlers.current.onEnd();
      }
      before = now;
    }, 200);
    return () => clearInterval(id);
  }, [until]);
  return left;
}

type StepperProps = {
  label: string;
  value: number;
  step: number;
  max: number;
  /** Go to the next round step (44 lb -> 45), instead of 44 -> 49. */
  snap?: boolean;
  text: FormText["ui"];
  onChange: (value: number) => void;
};

export function Stepper({ label, value, step, max, snap = false, text, onChange }: StepperProps) {
  const set = (next: number) => onChange(Math.min(max, Math.max(0, next)));
  const less = snap ? (Math.ceil(value / step) - 1) * step : value - step;
  const more = snap ? (Math.floor(value / step) + 1) * step : value + step;
  return (
    <div className="wr-stepper" role="group" aria-label={label}>
      <span className="ink-meta">{label}</span>
      <div className="wr-stepper__row">
        <button
          type="button"
          className="ink-icon-button touch-44"
          aria-label={`${label}: ${text.less}`}
          onClick={() => set(less)}
        >
          <Minus size={18} aria-hidden />
        </button>
        <output className="wr-stepper__value" data-chars={Math.min(5, String(value).length)}>{value}</output>
        <button
          type="button"
          className="ink-icon-button touch-44"
          aria-label={`${label}: ${text.more}`}
          onClick={() => set(more)}
        >
          <Plus size={18} aria-hidden />
        </button>
      </div>
    </div>
  );
}

/** The time between two sets. */
export function RestClock({ left, total, text }: { left: number; total: number; text: FormText["ui"] }) {
  return (
    <div className="wr-rest" data-soon={left <= SOON}>
      <Ring
        tracks={[{ value: total > 0 ? left / total : 0, colors: ["#ff5c61", "#ff8a3d"] }]}
        size={168}
        stroke={10}
        delayMs={0}
      >
        <p className="wr-rest__left" role="timer">
          {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}
        </p>
        <p className="ink-meta">{text.rest}</p>
      </Ring>
    </div>
  );
}
