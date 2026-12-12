"use client";

import type { CSSProperties, ReactNode } from "react";
import { useId } from "react";

export type RingTrack = {
  /** 0–1 share of the ring to fill. */
  value: number | null;
  /** Gradient stops for the stroke, start to end. */
  colors: [string, string];
  label?: string;
};

type RingProps = {
  tracks: RingTrack[];
  size?: number;
  stroke?: number;
  gap?: number;
  children?: ReactNode;
  className?: string;
  /** Delay before the strokes draw, so they land after the card arrives. */
  delayMs?: number;
};

/**
 * Concentric progress rings. Each stroke draws in once on mount (a one-shot
 * CSS animation of stroke-dashoffset), with a rounded cap and a soft glow in
 * its own colour. Rings sit in an SVG, so they cost one layer.
 */
export function Ring({ tracks, size = 132, stroke = 12, gap = 4, children, className = "", delayMs = 160 }: RingProps) {
  const uid = useId().replace(/:/g, "");
  const center = size / 2;

  return (
    <div className={`ink-ring ${className}`.trim()} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <defs>
          {tracks.map((track, i) => (
            <linearGradient key={i} id={`${uid}-g${i}`} x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor={track.colors[0]} />
              <stop offset="100%" stopColor={track.colors[1]} />
            </linearGradient>
          ))}
        </defs>
        {tracks.map((track, i) => {
          const r = center - stroke / 2 - i * (stroke + gap);
          if (r <= stroke) return null;
          const circumference = 2 * Math.PI * r;
          const share = Math.max(0, Math.min(1, track.value ?? 0));
          const style = {
            "--ring-len": circumference,
            "--ring-off": circumference * (1 - share),
            "--ring-delay": `${delayMs + i * 140}ms`,
            "--ring-glow": track.colors[1],
          } as CSSProperties;
          return (
            <g key={i} transform={`rotate(-90 ${center} ${center})`}>
              <circle className="ink-ring__track" cx={center} cy={center} r={r} strokeWidth={stroke} />
              {track.value != null && share > 0 ? (
                <circle
                  className="ink-ring__fill"
                  cx={center}
                  cy={center}
                  r={r}
                  strokeWidth={stroke}
                  stroke={`url(#${uid}-g${i})`}
                  strokeDasharray={circumference}
                  style={style}
                />
              ) : null}
            </g>
          );
        })}
      </svg>
      {children ? <div className="ink-ring__center">{children}</div> : null}
    </div>
  );
}
