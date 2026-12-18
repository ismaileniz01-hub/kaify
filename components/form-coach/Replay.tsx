"use client";

import { useEffect, useRef } from "react";
import type { Take } from "@/lib/form-coach/takes";
import { createSuit, withMiddles, type Color, type Spot } from "./body-suit";
import { CALM, SUIT_TOP } from "./paint-body";

/** A short rest before it starts over. */
const REST_MS = 700;
const SEEN = 0.3;
const MARGIN = 0.1;
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

/** The joints at `t`, between the two recorded pictures around it. */
function at({ frames }: Take, t: number): Spot[] {
  const next = frames.findIndex((frame) => frame.t >= t);
  const [a, b] = next <= 0 ? [frames.at(next)!, frames.at(next)!] : [frames[next - 1], frames[next]];
  const share = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0;
  return a.points.map(([x, y, v], i) => ({ x: x + (b.points[i][0] - x) * share, y: y + (b.points[i][1] - y) * share, v }));
}

type Props = {
  take: Take | undefined;
  label: string;
  note: string;
  /** Colour of the part that was wrong. */
  color: Color;
};

/** One rep of the set as a moving drawing. The part that was wrong glows. There is no picture of the person in it. */
export function Replay({ take, label, note, color }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const context = element?.getContext("2d");
    if (!element || !context || !take) return;
    const dense = Math.min(2, window.devicePixelRatio || 1);
    element.width = element.clientWidth * dense;
    element.height = element.clientHeight * dense;

    const all = take.frames.flatMap(({ points }) => points.filter((point) => point[2] >= SEEN));
    const [xs, ys] = [all.map(([x]) => x), all.map(([, y]) => y)];
    const [left, right, low, high] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys) + 0.06];
    const scale = Math.min(element.width / (right - left || 1), element.height / (high - low || 1)) * (1 - 2 * MARGIN);
    const place = ({ x, y }: Spot) => ({
      x: element.width / 2 + (x - (left + right) / 2) * scale,
      y: element.height / 2 - (y - (low + high) / 2) * scale,
    });
    const suit = createSuit();
    const marks = take.lines.map((line) => ({ line, color, strength: 1 }));

    const draw = (t: number, now: number) => {
      context.clearRect(0, 0, element.width, element.height);
      const spots = withMiddles(at(take, t).map((spot) => ({ ...place(spot), v: spot.v })));
      // Solid: here nobody stands behind the drawing.
      suit(context, spots, { top: SUIT_TOP, bottom: CALM, fill: 0.6, edge: dense * 1.3, marks, sweep: null }, now);
      for (const i of JOINTS) {
        if (spots[i].v < SEEN) continue;
        context.beginPath();
        context.arc(spots[i].x, spots[i].y, dense * 2, 0, 2 * Math.PI);
        context.fillStyle = "#fff";
        context.fill();
      }
    };

    const length = take.frames.at(-1)!.t;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(length / 2, 0);
      return;
    }
    let loop = 0;
    const began = performance.now();
    const tick = () => {
      const now = performance.now();
      draw(Math.min(length, (now - began) % (length + REST_MS)), now);
      loop = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(loop);
  }, [take, color]);

  if (!take) return null;
  return (
    <figure className="fc-replay">
      <canvas ref={canvas} aria-hidden />
      <figcaption>
        <b>{label}</b> {note}
      </figcaption>
    </figure>
  );
}
