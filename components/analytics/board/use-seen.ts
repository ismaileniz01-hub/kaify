"use client";

import { useEffect, useState } from "react";

/** Whether the element sits in something the user can scroll at all. */
function canScroll(node: Element): boolean {
  for (let el = node.parentElement; el; el = el.parentElement) {
    const overflow = getComputedStyle(el).overflowY;
    if ((overflow === "auto" || overflow === "scroll") && el.scrollHeight > el.clientHeight) return true;
  }
  const page = document.scrollingElement;
  return page != null && page.scrollHeight > page.clientHeight;
}

/**
 * Whether an element has been scrolled into view, once. Nothing counts until
 * the user scrolls: a card peeking in at the bottom when the page opens waits
 * for the first scroll, so its animation plays where it is watched. (When
 * there is nothing to scroll, cards in view count straight away.) The ref is
 * a callback, so a card that renders nothing until its data arrives is still
 * watched once it appears. Pass `waitForScroll` false for a card that should
 * play as soon as it is on screen when the page opens.
 */
export function useSeen<T extends Element>(threshold = 0.1, waitForScroll = true) {
  const [node, setNode] = useState<T | null>(null);
  const [scrolled, setScrolled] = useState(!waitForScroll);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!node || scrolled) return;
    if (!canScroll(node)) {
      setScrolled(true);
      return;
    }
    // Scroll events do not bubble; listening in the capture phase on the
    // document hears the board's own scroller as well as the page.
    const onScroll = () => setScrolled(true);
    document.addEventListener("scroll", onScroll, { capture: true, passive: true, once: true });
    return () => document.removeEventListener("scroll", onScroll, { capture: true });
  }, [node, scrolled]);

  useEffect(() => {
    if (!node || !scrolled || seen) return;
    if (typeof IntersectionObserver === "undefined") {
      setSeen(true);
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setSeen(true);
          observer.disconnect();
        }
      },
      { threshold, rootMargin: "0px 0px -4% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, scrolled, seen, threshold]);

  return { ref: setNode, seen };
}
