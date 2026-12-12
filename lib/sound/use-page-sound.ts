"use client";

import { useEffect } from "react";
import { playCardChime, playPageSound, type PageSound } from "@/lib/sound/ui-sounds";

/** Plays the page's arrival sound once when the page mounts. */
export function usePageSound(page: PageSound): void {
  useEffect(() => {
    playPageSound(page);
  }, [page]);
}

const WAVE_GAP_MS = 900;
const STAGGER_MS = 110;

/**
 * Rings a soft chime as each card lands. Cards mark themselves with an
 * attribute (`data-seen`) when they scroll into view and their entrance
 * plays, so the chime comes with the card, including cards further down
 * the page. Cards that land together ring one after another, a step higher
 * each time; after a pause the next wave starts low again.
 */
export function useCardChimes(selector: string, attribute = "data-seen"): void {
  useEffect(() => {
    if (typeof MutationObserver === "undefined") return;
    let step = 0;
    let last = -Infinity;
    let nextAt = 0;
    const timers: number[] = [];
    const ring = () => {
      const now = performance.now();
      if (now - last > WAVE_GAP_MS) step = 0;
      last = now;
      playCardChime(step);
      step += 1;
    };
    const observer = new MutationObserver((records) => {
      let landed = 0;
      for (const record of records) {
        const el = record.target;
        if (record.oldValue === null && el instanceof Element && el.hasAttribute(attribute) && el.matches(selector)) {
          landed += 1;
        }
      }
      // Queue them so two cards never ring as one, even across separate updates.
      for (let i = 0; i < landed; i++) {
        const now = performance.now();
        const at = Math.max(now, nextAt);
        nextAt = at + STAGGER_MS;
        timers.push(window.setTimeout(ring, at - now));
      }
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: [attribute], attributeOldValue: true });
    return () => {
      observer.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [selector, attribute]);
}
