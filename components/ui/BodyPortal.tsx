"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

/**
 * Renders a full-screen overlay into <body>. Inline, any transformed ancestor
 * (page entry animations) becomes the containing block of `position: fixed`
 * and its stacking context, so overlays opened off-screen or under the bottom
 * navigation (K-070, K-075).
 */
export function BodyPortal({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => {
    setHost(document.body);
  }, []);
  return host ? createPortal(children, host) : null;
}
