"use client";

import type { CSSProperties, ReactNode, Ref } from "react";
import { Flame, Gem, Snowflake, Trophy } from "lucide-react";
import { TrailArt, type ArtKind } from "./TrailArt";

/** One drawing beside the trail: what, where (% of width), how big, mirrored. */
export type SceneryItem = { kind: ArtKind; x: number; size: number; flip: boolean };

export type StopState = "done" | "current" | "next" | "locked";
export type StopKind = "day" | "chest" | "trophy" | "kai";

/** Row height of each kind of stop, in px. The road link spans half of two rows. */
export const STOP_HEIGHT: Record<StopKind, number> = { day: 100, chest: 132, trophy: 140, kai: 184 };
const NODE_SIZE: Record<StopKind, number> = { day: 64, chest: 76, trophy: 84, kai: 110 };
const EMBERS = [0, 1, 2, 3, 4, 5, 6, 7];

/** Horizontal place of a stop, in % of the road width: a wide snake. */
export function stopX(day: number, kind: StopKind): number {
  // Rounded: the last digits differ between the server's and the phone's sine.
  const off = Math.round(Math.sin(day * 0.62) * 3100) / 100;
  if (kind === "kai" || kind === "trophy") return off >= 0 ? 74 : 26;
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
  /** Which side of the node the token stands on, away from the next stop. */
  tokenSide?: "left" | "right";
  /** The zone's name on a gate across the road, on its first stop. */
  gate?: ReactNode;
  /** Drawings on the free sides of the trail. */
  scenery?: SceneryItem[];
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
  tokenSide = "right",
  gate,
  scenery,
}: RoadStopProps) {
  const height = STOP_HEIGHT[kind];
  const linkHeight = below ? height / 2 + below.height / 2 : 0;
  const lit = state === "done" || state === "current";
  const trail = below
    ? `M ${below.x} ${linkHeight} C ${below.x} ${linkHeight / 2} ${x} ${linkHeight / 2} ${x} 0`
    : "";
  const style = {
    height,
    "--x": x,
    "--node": `${NODE_SIZE[kind]}px`,
    "--i": enterIndex ?? 0,
    /* Drives the looping effects' stagger, so they travel down the road. */
    "--d": day,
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
          {/* A trail: worn edge, ground, then footsteps along the middle. */}
          <path className="sk-trail__edge" d={trail} vectorEffect="non-scaling-stroke" />
          <path className="sk-trail__ground" d={trail} vectorEffect="non-scaling-stroke" />
          <path
            className="sk-trail__steps"
            d={trail}
            pathLength={lit ? 1 : undefined}
            vectorEffect="non-scaling-stroke"
          />
          {lit ? (
            <path className="sk-trail__flow" d={trail} vectorEffect="non-scaling-stroke" />
          ) : null}
        </svg>
      )}

      {scenery?.map((item, n) => (
        <span
          key={n}
          className="sk-art"
          data-kind={item.kind}
          data-flip={item.flip || undefined}
          style={{ "--ax": item.x, "--as": `${item.size}px` } as CSSProperties}
          aria-hidden
        >
          <TrailArt kind={item.kind} />
        </span>
      ))}

      {day % 5 === 2 ? <span className="sk-star" aria-hidden /> : null}

      {gate ? (
        <span className="sk-stop__gate" aria-hidden>
          {gate}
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
            <Gem className="h-6 w-6" />
          ) : kind === "trophy" ? (
            <Trophy className="h-7 w-7" />
          ) : state === "current" ? (
            <>
              <Flame className="h-5 w-5" />
              <span className="sk-stop__num">{day}</span>
            </>
          ) : (
            <span className="sk-stop__num">{day}</span>
          ))}
        {freeze && (
          <span className="sk-stop__freeze">
            <Snowflake className="h-3 w-3" />
          </span>
        )}
      </span>

      {token ? (
        <span className="sk-stop__token" data-side={tokenSide} aria-hidden>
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
