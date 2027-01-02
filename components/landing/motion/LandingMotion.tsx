"use client";

import { useEffect } from "react";

/** Runs after the page and its pictures are there and the phone has a moment. */
function whenSettled(run: () => void): () => void {
  let timer = 0;
  let idle = 0;
  const wait = () => {
    if ("requestIdleCallback" in window) idle = window.requestIdleCallback(run, { timeout: 1200 });
    else timer = Number(setTimeout(run, 200));
  };
  if (document.readyState === "complete") wait();
  else window.addEventListener("load", wait, { once: true });
  return () => {
    window.removeEventListener("load", wait);
    if (idle) window.cancelIdleCallback(idle);
    clearTimeout(timer);
  };
}

/** Endless CSS loops (stars, rings, the ticker) rest while their section is far off screen. */
function restFarSections(root: HTMLElement): () => void {
  const sections = root.querySelectorAll<HTMLElement>("main > *, .landing-footer");
  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach(({ target, isIntersecting }) => target.toggleAttribute("data-away", !isIntersecting)),
    { rootMargin: "150px 0px" },
  );
  sections.forEach((section) => observer.observe(section));
  return () => {
    observer.disconnect();
    sections.forEach((section) => section.removeAttribute("data-away"));
  };
}

/**
 * Loads the homepage motion layer (GSAP + ScrollTrigger) after hydration, in
 * its own chunk, so it never weighs on first load or LCP.
 * Everything it does is an enhancement: the page is complete without it.
 */
export function LandingMotion() {
  useEffect(() => {
    const root = document.querySelector<HTMLElement>(".landing-site");
    if (!root) return;
    let cleanup: (() => void) | undefined;
    let cancelled = false;
    const wake = restFarSections(root);

    const forget = whenSettled(() => {
      void import("./runtime")
        .then(({ mountLandingMotion }) => {
          if (cancelled) return;
          cleanup = mountLandingMotion(root);
        })
        .catch(() => {
          // Motion is optional; a failed chunk leaves the static page intact.
        });
    });

    return () => {
      cancelled = true;
      forget();
      wake();
      cleanup?.();
    };
  }, []);

  return null;
}
