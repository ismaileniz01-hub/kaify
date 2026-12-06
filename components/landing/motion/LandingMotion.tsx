"use client";

import { useEffect } from "react";

/**
 * Loads the homepage motion layer (GSAP + ScrollTrigger + Lenis) after
 * hydration, in its own chunk, so it never weighs on first load or LCP.
 * Everything it does is an enhancement: the page is complete without it.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing-site");
    if (!root) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;

    void import("./runtime")
      .then(({ mountLandingMotion }) => {
        if (cancelled) return;
        cleanup = mountLandingMotion(root);
      })
      .catch(() => {
        // Motion is optional; a failed chunk leaves the static page intact.
      });

    return () => {
      cancelled = true;
      cleanup?.();
    };
  }, []);

  return null;
}
