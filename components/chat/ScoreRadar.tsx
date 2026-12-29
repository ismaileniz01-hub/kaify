"use client";

import type { CSSProperties } from "react";
import { RADAR_RINGS, radarPoint, radarShape } from "@/lib/analytics/radar";
import type { MuscleRadar } from "@/lib/chat/muscle-radar";
import { useLang } from "@/lib/lang-context";

const FRAME = { cx: 160, cy: 116, radius: 78 };

const signed = (change: number) => (change > 0 ? `+${change}` : `${change}`);

/** The scan as a shape: this one opens over the outline of the scan before it. */
export function ScoreRadar({ radar }: { radar: MuscleRadar }) {
  const { t } = useLang();
  const { muscles, before, changes, best } = radar;
  const count = muscles.length;
  // Three or five spokes end higher than eight: the picture ends with them.
  const height = Math.ceil(Math.max(...muscles.map((_, i) => radarPoint(FRAME, i, count, 114).y)) + 28);
  const name = (muscle: string) => t(`analysis.${muscle}`);
  return (
    <div className="chat-radar">
      {before ? (
        <p className="chat-radar__legend" aria-hidden>
          <span data-line="before">{t("chat.score.last_scan")}</span>
          <span data-line="now">{t("chat.score.this_scan")}</span>
        </p>
      ) : null}
      <svg viewBox={`0 0 320 ${height}`} role="img" aria-label={muscles.map((m) => `${name(m.muscle)} ${m.score}`).join(", ")}>
        {RADAR_RINGS.map((ring) => (
          <polygon key={ring} className="chat-radar__ring" points={radarShape(FRAME, muscles.map(() => ring))} />
        ))}
        {muscles.map((m, i) => {
          const end = radarPoint(FRAME, i, count, 100);
          return <line key={m.muscle} className="chat-radar__ring" x1={FRAME.cx} y1={FRAME.cy} x2={end.x} y2={end.y} />;
        })}
        {before ? <polygon className="chat-radar__before" points={radarShape(FRAME, before)} /> : null}
        <polygon className="chat-radar__now" points={radarShape(FRAME, muscles.map((m) => m.score))} />
        {muscles.map((m, i) => {
          const dot = radarPoint(FRAME, i, count, m.score);
          const label = radarPoint(FRAME, i, count, 114);
          const side = label.x - FRAME.cx;
          const anchor = side > 9 ? "start" : side < -9 ? "end" : "middle";
          // Above the top spoke, below the bottom one, centred beside the others.
          const lift = Math.abs(side) > 9 ? -2 : label.y < FRAME.cy ? -12 : 8;
          return (
            <g key={m.muscle} className="chat-radar__mark" data-best={m.muscle === best} style={{ "--i": i } as CSSProperties}>
              <circle cx={dot.x} cy={dot.y} r={m.muscle === best ? 4.5 : 3.2} />
              <text x={label.x} y={label.y + lift} textAnchor={anchor}>
                {name(m.muscle)}
                <tspan x={label.x} dy="14">
                  {m.score}
                </tspan>
              </text>
            </g>
          );
        })}
      </svg>
      {changes.length > 0 ? (
        <ul className="chat-radar__changes">
          {changes.map((m, i) => (
            <li key={m.muscle} data-trend={m.change! > 0 ? "up" : "down"} style={{ "--i": i } as CSSProperties}>
              {name(m.muscle)} <b>{signed(m.change!)}</b>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
