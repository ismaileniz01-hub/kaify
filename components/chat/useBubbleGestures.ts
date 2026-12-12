"use client";

import { useRef, useState, type PointerEvent } from "react";

const LONG_PRESS_MS = 450;
const SWIPE_TRIGGER = 56;
const SWIPE_MAX = 76;
const SLOP = 8;

/**
 * Touch gestures on a bubble: a long press opens its menu, and a sideways
 * pull toward the middle of the screen (right for the coach, left for you)
 * starts a reply. Vertical movement is left to the scroller.
 */
export function useBubbleGestures({
  enabled,
  inward,
  onLongPress,
  onSwipe,
}: {
  enabled: boolean;
  /** +1 when the reply pull goes right, -1 when it goes left. */
  inward: 1 | -1;
  onLongPress?: () => void;
  onSwipe?: () => void;
}) {
  const [pull, setPull] = useState(0);
  const start = useRef<{ x: number; y: number; id: number } | null>(null);
  const timer = useRef<number | null>(null);
  const swiping = useRef(false);

  const clearTimer = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };

  const end = () => {
    clearTimer();
    if (swiping.current && pull >= SWIPE_TRIGGER) onSwipe?.();
    swiping.current = false;
    start.current = null;
    setPull(0);
  };

  if (!enabled) return { pull: 0, handlers: {} };

  return {
    pull,
    handlers: {
      onPointerDown: (event: PointerEvent<HTMLElement>) => {
        if (event.pointerType === "mouse" && event.button !== 0) return;
        start.current = { x: event.clientX, y: event.clientY, id: event.pointerId };
        clearTimer();
        if (onLongPress) {
          timer.current = window.setTimeout(() => {
            timer.current = null;
            if (!swiping.current) onLongPress();
          }, LONG_PRESS_MS);
        }
      },
      onPointerMove: (event: PointerEvent<HTMLElement>) => {
        const origin = start.current;
        if (!origin || origin.id !== event.pointerId) return;
        const dx = (event.clientX - origin.x) * inward;
        const dy = event.clientY - origin.y;
        if (!swiping.current) {
          if (Math.abs(dy) > SLOP) {
            clearTimer();
            start.current = null;
            return;
          }
          if (dx > SLOP && onSwipe) {
            swiping.current = true;
            clearTimer();
          } else {
            return;
          }
        }
        setPull(Math.max(0, Math.min(SWIPE_MAX, dx)));
      },
      onPointerUp: end,
      onPointerCancel: end,
      onPointerLeave: () => {
        if (!swiping.current) clearTimer();
      },
    },
  };
}
