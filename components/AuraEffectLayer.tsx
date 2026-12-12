"use client";

import { useEffect, useRef, type CSSProperties } from "react";
import type { AvatarEffect, AuraMotif } from "@/lib/aura-effects";
import { auraCssVars, type AuraVisualConfig } from "@/lib/aura-effects";
import { getMotionBudget, particleCount } from "@/lib/motion/perf-guards";

type AuraEffectLayerProps = {
  effect: AvatarEffect;
  config: AuraVisualConfig;
  /** Scale inset for xs/sm/md/lg/xl containers */
  scale?: "sm" | "md" | "lg";
  className?: string;
};

/** How many moving pieces each motif draws at full budget. */
const PIECES: Record<AuraMotif, number> = {
  neon: 0,
  flame: 5,
  crystal: 4,
  rays: 0,
  mist: 0,
  crown: 8,
  holy: 3,
  embers: 10,
  ripple: 3,
  electric: 3,
  phoenix: 8,
  nebula: 10,
  thunder: 3,
  eclipse: 6,
  prism: 6,
};

const RUNES = ["ᚠ", "ᚢ", "ᚦ", "ᚨ", "ᚱ", "ᚲ"];

/** Jagged arcs for the electric aura, drawn on a 100×100 box around Kai. */
const ARCS = [
  "M14 38 L22 30 L19 26 L28 18 L26 14 L35 9",
  "M86 62 L78 70 L82 74 L72 82 L75 86 L65 92",
  "M88 30 L80 36 L84 42 L76 46",
];

/**
 * Animated aura behind an avatar. Every aura has its own motif (neon orbit,
 * flame tongues, crystal frame, …). Pieces only move while the aura is on
 * screen, and under reduced motion only the still glow remains.
 */
export function AuraEffectLayer({ effect, config, scale = "md", className = "" }: AuraEffectLayerProps) {
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry?.isIntersecting) node.removeAttribute("data-off");
      else node.setAttribute("data-off", "");
    });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  if (effect === "none") return null;

  const motif = config.motif;
  const count = particleCount(PIECES[motif], getMotionBudget());
  const style = auraCssVars(config);

  return (
    <div
      ref={ref}
      className={`kaura kaura--${scale} ${className}`.trim()}
      data-motif={motif}
      style={style}
      aria-hidden
    >
      <span className="kaura__glow" />
      <span className="kaura__ring" />
      <span className="kaura__ring kaura__ring--2" />
      {motif === "electric" ? (
        <svg className="kaura__arcs" viewBox="0 0 100 100" fill="none">
          {ARCS.slice(0, Math.max(1, count)).map((d, i) => (
            <path key={d} d={d} style={{ "--k": i } as CSSProperties} />
          ))}
        </svg>
      ) : null}
      {motif === "eclipse"
        ? RUNES.slice(0, Math.max(3, count)).map((rune, i) => (
            <span key={rune} className="kaura__rune" style={{ "--k": i, "--n": RUNES.length } as CSSProperties}>
              {rune}
            </span>
          ))
        : null}
      {motif === "phoenix" ? (
        <>
          <span className="kaura__wing kaura__wing--l" />
          <span className="kaura__wing kaura__wing--r" />
        </>
      ) : null}
      {motif !== "eclipse" && motif !== "electric"
        ? Array.from({ length: count }, (_, i) => (
            <span key={i} className="kaura__p" style={{ "--k": i, "--n": count } as CSSProperties} />
          ))
        : null}
    </div>
  );
}
