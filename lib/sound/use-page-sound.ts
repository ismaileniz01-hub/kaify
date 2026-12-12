"use client";

import { useEffect, useRef } from "react";
import { claimFirstVisit, playCardChime, playPageSound, type PageSound } from "@/lib/sound/ui-sounds";

const WAVE_GAP_MS = 900;
const STAGGER_MS = 110;

/**
 * Rings a soft chime as each card lands. Cards mark themselves with an
 * attribute (`data-seen`) when they scroll into view and their entrance
 * plays, so the chime comes with the card, including cards further down
 * the page. Cards that land together ring one after another, a step higher
 * each time; after a pause the next wave starts low again.
 */
function watchCardChimes(selector: string, attribute: string): () => void {
  if (typeof MutationObserver === "undefined") return () => undefined;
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
}

/**
 * The page's arrival sound, only on the first visit since the app was
 * launched; coming back to the page later stays quiet. With `cardChimes`,
 * that first visit also rings a chime as each matching card lands.
 */
export function usePageSound(page: PageSound, options: { cardChimes?: string; attribute?: string } = {}): void {
  const { cardChimes, attribute = "data-seen" } = options;
  // Decided once per mount: React may run the effect twice in development.
  const first = useRef<boolean | null>(null);
  useEffect(() => {
    if (first.current === null) first.current = claimFirstVisit(page);
    if (!first.current) return;
    playPageSound(page);
    return cardChimes ? watchCardChimes(cardChimes, attribute) : undefined;
  }, [page, cardChimes, attribute]);
}
