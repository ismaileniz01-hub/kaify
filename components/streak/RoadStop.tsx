"use client";

import type { CSSProperties, ReactNode, Ref } from "react";
import { Flame, Gem, Snowflake, Trophy } from "lucide-react";

export type StopState = "done" | "current" | "next" | "locked";
export type StopKind = "day" | "chest" | "trophy" | "kai";

/** Row height of each kind of stop, in px. The road link spans half of two rows. */
export const STOP_HEIGHT: Record<StopKind, number> = { day: 58, chest: 88, trophy: 96, kai: 140 };
const NODE_SIZE: Record<StopKind, number> = { day: 36, chest: 50, trophy: 56, kai: 80 };
const EMBERS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Horizontal place of a stop, in % of the road width: a gentle snake. */
export function stopX(day: number, kind: StopKind): number {
  const off = Math.sin(day * 0.78) * 26;
  if (kind === "kai" || kind === "trophy") return off >= 0 ? 70 : 30;
  return 50 + off;
}

type RoadStopProps = {
  day: number;
  kind: StopKind;
  state: StopState;
  x: number;
  /** Place and row height of the stop below, or null for the first stop. */
  below: { x: number; height: number } | null;
  /** Order in the opening cascade, or null when this stop sits out of view. */
  enterIndex: number | null;
  claimed?: boolean;
  freeze?: boolean;
  label: string;
  rowRef?: Ref<HTMLLIElement>;
  /** Content that replaces the default node face (the Kai avatar). */
  face?: ReactNode;
  /** Which stretch of the road (0–3); each has its own colour. */
  zone?: number;
  zoneStart?: boolean;
  /** The player token standing on today's stop. */
  token?: ReactNode;
  side?: ReactNode;
};

export function RoadStop({
  day,
  kind,
  state,
  x,
  below,
  enterIndex,
  claimed = false,
  freeze = false,
  label,
  rowRef,
  face,
  side,
  zone = 0,
  zoneStart = false,
  token,
}: RoadStopProps) {
  const height = STOP_HEIGHT[kind];
  const linkHeight = below ? height / 2 + below.height / 2 : 0;
  const lit = state === "done" || state === "current";
  const style = {
    height,
    "--x": x,
    "--node": `${NODE_SIZE[kind]}px`,
    "--i": enterIndex ?? 0,
  } as CSSProperties;

  return (
    <li
      ref={rowRef}
      className="sk-stop"
      data-kind={kind}
      data-state={state}
      data-enter={enterIndex != null || undefined}
      data-claimed={claimed || undefined}
      data-zone={zone}
      data-zone-start={zoneStart || undefined}
      aria-current={state === "current" ? "step" : undefined}
      aria-label={label}
      style={style}
    >
      {below && (
        <svg
          className="sk-stop__link"
          data-lit={lit || undefined}
          style={{ top: height / 2, height: linkHeight }}
          viewBox={`0 0 100 ${linkHeight}`}
          preserveAspectRatio="none"
          aria-hidden
        >
          {/* Drawn from the stop below up to this one, so the road grows upward. */}
          <path
            d={`M ${below.x} ${linkHeight} C ${below.x} ${linkHeight / 2} ${x} ${linkHeight / 2} ${x} 0`}
            pathLength={lit ? 1 : undefined}
            vectorEffect="non-scaling-stroke"
          />
        </svg>
      )}

      {day % 7 === 0 ? (
        <span className="sk-stop__mile" aria-hidden>
          {day}
        </span>
      ) : null}

      <span className="sk-stop__node" aria-hidden>
        {state === "current" && <span key={claimed ? "claimed" : "idle"} className="sk-stop__halo" />}
        {state === "current" && (
          <span key={claimed ? "embers-claimed" : "embers"} className="sk-embers">
            {EMBERS.map((e) => (
              <span key={e} style={{ "--e": e } as CSSProperties} />
            ))}
          </span>
        )}
        {face ??
          (kind === "chest" ? (
            <Gem className="h-5 w-5" />
          ) : kind === "trophy" ? (
            <Trophy className="h-6 w-6" />
          ) : state === "current" ? (
            <>
              <Flame className="h-4 w-4" />
              <span className="sk-stop__num">{day}</span>
            </>
          ) : (
            <span className="sk-stop__num">{day}</span>
          ))}
        {freeze && (
          <span className="sk-stop__freeze">
            <Snowflake className="h-2.5 w-2.5" />
          </span>
        )}
      </span>

      {token ? (
        <span className="sk-stop__token" aria-hidden>
          {token}
        </span>
      ) : null}

      {side && (
        <div className="sk-stop__side" data-side={x >= 50 ? "start" : "end"}>
          {side}
        </div>
      )}
    </li>
  );
}

export function GemChip({ amount }: { amount: number }) {
  return (
    <span className="sk-gem">
      <Gem className="h-3 w-3" />+{amount}
    </span>
  );
}
