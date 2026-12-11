"use client";

import { useEffect, useState } from "react";

/**
 * Whether an element has scrolled into view, once. The ref is a callback, so
 * the observer attaches whenever the element appears: a card that renders
 * nothing until its data arrives still gets watched.
 */
export function useSeen<T extends Element>(threshold = 0.25) {
  const [node, setNode] = useState<T | null>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (!node || seen) return;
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
      { threshold, rootMargin: "0px 0px -8% 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [node, seen, threshold]);

  return { ref: setNode, seen };
}
