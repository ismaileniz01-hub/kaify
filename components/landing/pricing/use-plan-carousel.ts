"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const PHONE = "(max-width: 1023px)";
const MOTION_OK = "(prefers-reduced-motion: no-preference)";

function isPhone() {
  return typeof window !== "undefined" && window.matchMedia(PHONE).matches;
}

/** Horizontal distance from the track's centre to a column's centre (works in LTR and RTL). */
function offsetToCenter(track: HTMLElement, column: HTMLElement) {
  const t = track.getBoundingClientRect();
  const c = column.getBoundingClientRect();
  return c.left + c.width / 2 - (t.left + t.width / 2);
}

/**
 * Phones: the plans are a swipe row. It opens on the recommended plan, the
 * picker above it follows the swipe, and a tap on the picker slides there.
 * Wide screens keep the grid and the picker stays hidden.
 */
export function usePlanCarousel(count: number, initial: number) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState(initial);

  const columns = useCallback(
    () => Array.from(trackRef.current?.querySelectorAll<HTMLElement>("[data-plan-column]") ?? []),
    [],
  );

  const goTo = useCallback(
    (index: number, smooth = true) => {
      const track = trackRef.current;
      const column = columns()[index];
      if (!track || !column || !isPhone()) return;
      track.scrollBy({
        left: offsetToCenter(track, column),
        behavior: smooth && window.matchMedia(MOTION_OK).matches ? "smooth" : "auto",
      });
    },
    [columns],
  );

  // Open on the recommended plan without moving the page vertically.
  useEffect(() => {
    goTo(initial, false);
  }, [goTo, initial]);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const all = columns();
        let best = 0;
        let bestDistance = Infinity;
        all.forEach((column, i) => {
          const distance = Math.abs(offsetToCenter(track, column));
          if (distance < bestDistance) {
            bestDistance = distance;
            best = i;
          }
        });
        setActive(Math.max(0, Math.min(count - 1, best)));
      });
    };
    track.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      track.removeEventListener("scroll", onScroll);
    };
  }, [columns, count]);

  return { trackRef, active, goTo };
}
