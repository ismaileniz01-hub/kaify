import { useId } from "react";

/**
 * A pile of cut gems that grows with the pack: one stone, a trio, a heap,
 * then a heap with a crown of sparkles. Pure SVG, so it is crisp at any size.
 */

type Stone = { x: number; y: number; s: number; hue: "violet" | "pink" | "blue" };

const PILES: Record<1 | 2 | 3 | 4, Stone[]> = {
  1: [{ x: 50, y: 52, s: 1.15, hue: "violet" }],
  2: [
    { x: 32, y: 60, s: 0.8, hue: "pink" },
    { x: 68, y: 60, s: 0.8, hue: "blue" },
    { x: 50, y: 46, s: 1, hue: "violet" },
  ],
  3: [
    { x: 24, y: 66, s: 0.66, hue: "blue" },
    { x: 76, y: 66, s: 0.66, hue: "pink" },
    { x: 38, y: 58, s: 0.78, hue: "violet" },
    { x: 62, y: 58, s: 0.78, hue: "blue" },
    { x: 50, y: 42, s: 0.95, hue: "violet" },
  ],
  4: [
    { x: 18, y: 70, s: 0.58, hue: "pink" },
    { x: 82, y: 70, s: 0.58, hue: "blue" },
    { x: 34, y: 66, s: 0.7, hue: "violet" },
    { x: 66, y: 66, s: 0.7, hue: "pink" },
    { x: 26, y: 52, s: 0.62, hue: "blue" },
    { x: 74, y: 52, s: 0.62, hue: "violet" },
    { x: 42, y: 50, s: 0.8, hue: "pink" },
    { x: 58, y: 50, s: 0.8, hue: "blue" },
    { x: 50, y: 34, s: 1, hue: "violet" },
  ],
};

const HUES = {
  violet: ["#f3e8ff", "#b48cff", "#6d28d9"],
  pink: ["#ffe4f1", "#ff7aa2", "#be185d"],
  blue: ["#e0f2ff", "#7cc4ff", "#1d4ed8"],
} as const;

function Stone({ stone, gid }: { stone: Stone; gid: string }) {
  const [, , deep] = HUES[stone.hue];
  return (
    <g transform={`translate(${stone.x} ${stone.y}) scale(${stone.s})`}>
      {/* Crown, girdle and pavilion of a brilliant cut, seen from the side. */}
      <path d="M-14 -6 L-8 -14 H8 L14 -6 Z" fill={`url(#${gid}-${stone.hue}-top)`} />
      <path d="M-14 -6 H14 L0 16 Z" fill={`url(#${gid}-${stone.hue}-body)`} />
      <path d="M-8 -14 L-4 -6 L0 -14 L4 -6 L8 -14" fill="none" stroke="rgba(255,255,255,0.55)" strokeWidth={0.9} />
      <path d="M-14 -6 L-4 -6 L0 16 M4 -6 L14 -6 M4 -6 L0 16" fill="none" stroke={deep} strokeOpacity={0.45} strokeWidth={0.9} />
      <path d="M-9 -9 L-6 -12" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.9} />
    </g>
  );
}

export function GemArt({ tier, size = 96 }: { tier: 1 | 2 | 3 | 4; size?: number }) {
  const gid = useId().replace(/:/g, "");
  const stones = PILES[tier];
  return (
    <svg className="mk-gem-art" viewBox="0 0 100 90" width={size} height={(size * 90) / 100} aria-hidden>
      <defs>
        {(Object.keys(HUES) as (keyof typeof HUES)[]).map((hue) => (
          <g key={hue}>
            <linearGradient id={`${gid}-${hue}-top`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor={HUES[hue][0]} />
              <stop offset="1" stopColor={HUES[hue][1]} />
            </linearGradient>
            <linearGradient id={`${gid}-${hue}-body`} x1="0" y1="0" x2="0.6" y2="1">
              <stop offset="0" stopColor={HUES[hue][1]} />
              <stop offset="1" stopColor={HUES[hue][2]} />
            </linearGradient>
          </g>
        ))}
        <radialGradient id={`${gid}-glow`}>
          <stop offset="0" stopColor="#b48cff" stopOpacity={0.55} />
          <stop offset="1" stopColor="#b48cff" stopOpacity={0} />
        </radialGradient>
      </defs>
      <ellipse cx={50} cy={60} rx={46} ry={30} fill={`url(#${gid}-glow)`} />
      <ellipse cx={50} cy={84} rx={10 + tier * 8} ry={3.5} fill="rgba(0,0,0,0.45)" />
      {stones.map((stone, i) => (
        <Stone key={i} stone={stone} gid={gid} />
      ))}
      {tier >= 3 ? (
        <g className="mk-gem-art__sparkles" fill="#fff">
          <path d="M14 22 l1.6 4 4 1.6 -4 1.6 -1.6 4 -1.6 -4 -4 -1.6 4 -1.6z" />
          <path d="M86 16 l1.2 3 3 1.2 -3 1.2 -1.2 3 -1.2 -3 -3 -1.2 3 -1.2z" />
          {tier === 4 ? <path d="M70 6 l1 2.4 2.4 1 -2.4 1 -1 2.4 -1 -2.4 -2.4 -1 2.4 -1z" /> : null}
        </g>
      ) : null}
    </svg>
  );
}
