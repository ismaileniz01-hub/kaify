"use client";

import { useEffect, useRef } from "react";
import type { Take } from "@/lib/form-coach/takes";
import { BONES, HEAD, NECK } from "./paint-body";

/** A short rest before it starts over. */
const REST_MS = 700;
const SEEN = 0.3;
const MARGIN = 0.1;
const JOINTS = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];

type Spot = { x: number; y: number; v: number };
const between = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, v: Math.max(a.v, b.v) });

/** The joints at `t`, between the two recorded pictures around it. */
function at({ frames }: Take, t: number): Spot[] {
  const next = frames.findIndex((frame) => frame.t >= t);
  const [a, b] = next <= 0 ? [frames.at(next)!, frames.at(next)!] : [frames[next - 1], frames[next]];
  const share = b.t > a.t ? Math.min(1, (t - a.t) / (b.t - a.t)) : 0;
  const spots = a.points.map(([x, y, v], i) => ({ x: x + (b.points[i][0] - x) * share, y: y + (b.points[i][1] - y) * share, v }));
  spots[NECK] = between(spots[11], spots[12]);
  spots[HEAD] = between(spots[7], spots[8]);
  return spots;
}

/** One rep of the set as a moving drawing. The part that was wrong is red. There is no picture of the person in it. */
export function Replay({ take, label, note }: { take: Take | undefined; label: string; note: string }) {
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
    const isWrong = new Set(take.lines.map(([a, b]) => `${a}-${b}`));
    const extra = take.lines.filter(([a, b]) => !BONES.some(([c, d]) => (a === c && b === d) || (a === d && b === c)));

    const draw = (t: number) => {
      context.clearRect(0, 0, element.width, element.height);
      context.lineCap = context.lineJoin = "round";
      const spots = at(take, t);
      for (const [a, b] of [...BONES, ...extra]) {
        if (Math.min(spots[a].v, spots[b].v) < SEEN) continue;
        const red = isWrong.has(`${a}-${b}`) || isWrong.has(`${b}-${a}`);
        const [from, to] = [place(spots[a]), place(spots[b])];
        context.beginPath();
        context.moveTo(from.x, from.y);
        context.lineTo(to.x, to.y);
        context.lineWidth = dense * (red ? 8 : 4.5);
        context.strokeStyle = red ? "#ff4d4f" : "#5eead4";
        context.stroke();
      }
      const [neck, head] = [place(spots[NECK]), place(spots[HEAD])];
      context.beginPath();
      context.arc(head.x, head.y, Math.hypot(head.x - neck.x, head.y - neck.y) * 0.5, 0, 2 * Math.PI);
      context.fillStyle = "#5eead4";
      context.fill();
      for (const i of JOINTS) {
        if (spots[i].v < SEEN) continue;
        const { x, y } = place(spots[i]);
        context.beginPath();
        context.arc(x, y, dense * 3.5, 0, 2 * Math.PI);
        context.fillStyle = "#fff";
        context.fill();
      }
    };

    const length = take.frames.at(-1)!.t;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      draw(length / 2);
      return;
    }
    let loop = 0;
    const began = performance.now();
    const tick = () => {
      draw(Math.min(length, (performance.now() - began) % (length + REST_MS)));
      loop = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(loop);
  }, [take]);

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
