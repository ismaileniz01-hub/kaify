"use client";

import { useEffect, useState, type RefObject } from "react";
import { useKaiReady } from "./KaiStage";

/**
 * Google's script keeps a slow phone busy for most of a second. It loads when
 * the visitor touches the card, or once Kai has settled in.
 */
export function useLateCaptcha(inside: RefObject<HTMLElement | null>): boolean {
  const kaiReady = useKaiReady();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (on) return;
    const start = () => setOn(true);
    const card = inside.current?.closest(".card");
    const events = ["focusin", "pointerdown", "keydown"] as const;
    events.forEach((ev) => card?.addEventListener(ev, start));
    const timer = kaiReady ? setTimeout(start, 3500) : undefined;
    return () => {
      events.forEach((ev) => card?.removeEventListener(ev, start));
      clearTimeout(timer);
    };
  }, [inside, on, kaiReady]);
  return on;
}
