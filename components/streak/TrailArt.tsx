/* Hand-drawn scenery beside the streak trail. Flat shapes in three tones
   (.t1 body, .t2 light, .t3 shade, .ts strokes), tinted by the zone in CSS. */

import type { ReactNode } from "react";

export type ArtKind =
  | "pine"
  | "spruce"
  | "bush"
  | "rock"
  | "grass"
  | "flower"
  | "mountain"
  | "crystal";

/** Scenery per zone: meadow, forest, mountains, then the gold peaks. */
export const ZONE_ART: readonly (readonly ArtKind[])[] = [
  ["bush", "flower", "rock", "grass"],
  ["pine", "spruce", "bush", "pine"],
  ["mountain", "rock", "spruce", "mountain"],
  ["crystal", "rock", "crystal", "grass"],
];

export function TrailArt({ kind }: { kind: ArtKind }) {
  return (
    <svg viewBox="0 0 48 48" aria-hidden>
      {ART[kind]}
    </svg>
  );
}

const ART: Record<ArtKind, ReactNode> = {
  pine: (
    <>
      <rect x="22" y="38" width="4" height="9" className="t3" />
      <path d="M24 3 L37 21 H31 L41 35 H7 L17 21 H11 Z" className="t1" />
      <path d="M24 3 L37 21 H31 L41 35 H24 Z" className="t3" />
      <path d="M24 3 L29 10 H24 Z" className="t2" />
    </>
  ),
  spruce: (
    <>
      <rect x="22.5" y="40" width="3" height="7" className="t3" />
      <path d="M24 1 L31 13 H27.5 L34 25 H29.5 L37 41 H11 L18.5 25 H14 L20.5 13 H17 Z" className="t1" />
      <path d="M24 1 L31 13 H27.5 L34 25 H29.5 L37 41 H24 Z" className="t3" />
    </>
  ),
  bush: (
    <>
      <circle cx="15" cy="37" r="10" className="t1" />
      <circle cx="31" cy="35" r="12" className="t1" />
      <circle cx="23" cy="30" r="9" className="t1" />
      <path d="M5 47 H44 V41 C40 44 34 46 24 46 C14 46 8 44 5 41 Z" className="t3" />
      <circle cx="20" cy="27" r="3" className="t2" />
      <circle cx="33" cy="30" r="2.5" className="t2" />
    </>
  ),
  rock: (
    <>
      <path d="M5 46 L11 31 L22 24 L35 28 L43 46 Z" className="t1" />
      <path d="M22 24 L27 35 L43 46 L35 28 Z" className="t3" />
      <path d="M11 31 L22 24 L19 30 Z" className="t2" />
    </>
  ),
  grass: (
    <path
      d="M12 46 C12 38 9 34 6 31 M18 46 C18 36 20 30 23 25 M24 46 C24 40 26 36 30 33 M30 46 C31 38 35 34 40 32"
      className="ts"
    />
  ),
  flower: (
    <>
      <path d="M16 46 C16 38 14 33 12 30 M28 46 C28 36 30 30 33 26" className="ts" />
      <circle cx="12" cy="28" r="3.5" className="t2" />
      <circle cx="33" cy="24" r="4" className="t2" />
      <circle cx="33" cy="24" r="1.4" className="t3" />
    </>
  ),
  mountain: (
    <>
      <path d="M1 47 L17 15 L25 28 L31 20 L47 47 Z" className="t1" />
      <path d="M17 15 L25 28 L31 20 L47 47 H28 Z" className="t3" />
      <path d="M17 15 L21.5 24 L18.5 22.5 L15 25 Z" className="t2" />
      <path d="M31 20 L34.5 26 L31.5 25 L29 27 Z" className="t2" />
    </>
  ),
  crystal: (
    <>
      <path d="M19 47 L15 27 L21 9 L27 27 L25 47 Z" className="t1" />
      <path d="M21 9 L27 27 L25 47 L22 47 Z" className="t2" />
      <path d="M29 47 L28 35 L33 26 L37 35 L35 47 Z" className="t1" />
      <path d="M33 26 L37 35 L35 47 L33 47 Z" className="t2" />
      <path d="M10 47 L9 40 L12 35 L15 41 L14 47 Z" className="t3" />
    </>
  ),
};
