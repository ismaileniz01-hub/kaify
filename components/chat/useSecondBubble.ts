"use client";

import { useEffect, useRef, useState } from "react";
import { secondBubbleDelayMs } from "@/lib/chat/split-bubbles";
import { prefersReducedMotion } from "@/lib/chat/typed-reveal";

/**
 * True once the second message of a two-part reply may show. A reply that
 * arrives now pauses as if the coach were still typing; old ones do not.
 */
export function useSecondBubble(rest: string | null, live: boolean): boolean {
  const [shown, setShown] = useState(!live);
  const has = rest !== null;
  const restRef = useRef(rest);
  restRef.current = rest;

  useEffect(() => {
    if (!has || shown) return;
    const delay = prefersReducedMotion() ? 0 : secondBubbleDelayMs(restRef.current ?? "");
    const timer = window.setTimeout(() => setShown(true), delay);
    return () => window.clearTimeout(timer);
  }, [has, shown]);

  return shown;
}
