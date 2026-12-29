"use client";

import { useEffect, useRef, useState } from "react";

/**
 * "still": the finished picture (server, reduced motion). With motion on it is
 * "wait" while the element is away and "play" while it is on screen, so an
 * animation runs again each time the visitor comes back to it.
 */
export type ScreenState = "still" | "wait" | "play";

export function useOnScreen<T extends Element>(threshold = 0.35) {
  const ref = useRef<T>(null);
  const [state, setState] = useState<ScreenState>("still");

  useEffect(() => {
    const node = ref.current;
    if (!node || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
    setState("wait");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry) return;
        if (!entry.isIntersecting) setState("wait");
        else if (entry.intersectionRatio >= threshold) setState("play");
      },
      { threshold: [0, threshold] },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [threshold]);

  return { ref, state };
}
