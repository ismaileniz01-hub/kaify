"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Check, Lightbulb } from "lucide-react";
import { celebrate } from "@/components/app-ui/celebrate";

const DONE_KEY = "kaify-workout-done";
const DONE_LIMIT = 60;

/** Ticked exercises per plan message, kept on this device only. */
function useWorkoutTicks(doneKey?: string) {
  const [done, setDone] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    if (!doneKey) return;
    try {
      const all = JSON.parse(localStorage.getItem(DONE_KEY) ?? "{}") as Record<string, string[]>;
      setDone(new Set(all[doneKey] ?? []));
    } catch {
      // Storage blocked: ticks last for this visit only.
    }
  }, [doneKey]);

  const toggle = (id: string) => {
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setDone(next);
    if (!doneKey) return;
    try {
      const all = JSON.parse(localStorage.getItem(DONE_KEY) ?? "{}") as Record<string, string[]>;
      all[doneKey] = [...next];
      const keys = Object.keys(all);
      for (const old of keys.slice(0, Math.max(0, keys.length - DONE_LIMIT))) delete all[old];
      localStorage.setItem(DONE_KEY, JSON.stringify(all));
    } catch {
      // Not saved; the tick still shows.
    }
  };
  return { done, toggle };
}

export type WorkoutPlanCardExercise = {
  name: string;
  setsLabel?: string;
  notes?: string;
};

export type WorkoutPlanCardDay = {
  day: string;
  focus: string;
  exercises: WorkoutPlanCardExercise[];
};

type WorkoutPlanCardProps = {
  primary: string;
  primaryLight: string;
  ring: string;
  title: string;
  subtitle: string;
  days: WorkoutPlanCardDay[];
  tipsLabel?: string;
  tips?: string[];
  className?: string;
  /** Saves ticks under this key (the message id). */
  doneKey?: string;
};

const FOCUS_COLORS = ["#ef4444", "#f97316", "#eab308", "#22c55e", "#3b82f6", "#a855f7"];

export function WorkoutPlanCard({
  primary,
  primaryLight,
  title,
  subtitle,
  days,
  tipsLabel,
  tips,
  className,
  doneKey,
}: WorkoutPlanCardProps) {
  const { done, toggle } = useWorkoutTicks(doneKey);
  const dayRefs = useRef<(HTMLDivElement | null)[]>([]);
  const tick = (di: number, ei: number) => {
    const id = `${di}-${ei}`;
    const finishing =
      !done.has(id) &&
      days[di]!.exercises.every((_, j) => j === ei || done.has(`${di}-${j}`));
    toggle(id);
    // The day's last exercise: a little party on that day.
    if (finishing) {
      celebrate(dayRefs.current[di] ?? null, {
        colors: [primary, primaryLight, "#ffffff", "#3ddc97"],
        count: 22,
        spread: 120,
      });
    }
  };
  const dayCount = days.length;
  const ringPct = Math.min(100, Math.round((dayCount / 7) * 100));

  return (
    <div
      className={`chat-card-unfold overflow-hidden rounded-2xl ${className ?? ""}`}
      style={{
        backgroundColor: "var(--ink-1)",
        border: "1px solid var(--ink-line)",
      }}
    >
      <div className="flex items-center gap-3 p-3" style={{ borderBottom: "1px solid var(--ink-line)" }}>
        <div
          className="flex h-14 w-14 items-center justify-center rounded-full text-lg font-semibold text-white"
          style={{
            background: `conic-gradient(${primary} ${ringPct}%, var(--ink-3) ${ringPct}%)`,
          }}
        >
          {dayCount}
        </div>
        <div className="min-w-0">
          <p className="text-sm font-bold text-white">{title}</p>
          <p className="truncate text-xs text-zinc-400">{subtitle}</p>
        </div>
      </div>

      <div className="flex flex-col gap-2 p-2">
        {days.map((day, di) => {
          const focusColor = FOCUS_COLORS[di % FOCUS_COLORS.length]!;
          const dayDone =
            day.exercises.length > 0 && day.exercises.every((_, ei) => done.has(`${di}-${ei}`));
          return (
            <div
              key={`${day.day}-${di}`}
              ref={(el) => {
                dayRefs.current[di] = el;
              }}
              className="workout-day rounded-xl px-3 py-2"
              data-done={dayDone || undefined}
              style={{ backgroundColor: `${primary}14`, "--day-c": primary } as CSSProperties}
            >
              <div className="mb-1.5 flex items-center gap-2">
                <div
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                  style={{
                    background: primary,
                  }}
                >
                  {di + 1}
                </div>
                <p className="min-w-0 flex-1 truncate text-xs font-bold text-white">
                  {day.day}
                </p>
                {day.focus ? (
                  <span
                    className="shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ backgroundColor: `${focusColor}22`, color: focusColor }}
                  >
                    {day.focus}
                  </span>
                ) : null}
              </div>
              {day.exercises.map((ex, ei) => {
                const ticked = done.has(`${di}-${ei}`);
                return (
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={ticked}
                  key={`${ex.name}-${ei}`}
                  onClick={() => tick(di, ei)}
                  className="workout-ex flex w-full items-start gap-2 py-1 text-start"
                  data-done={ticked || undefined}
                >
                  <span className="workout-ex__tick" aria-hidden>
                    {ticked ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : ei + 1}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="workout-ex__name truncate text-[12px] font-medium text-white">
                        {ex.name}
                      </span>
                      {ex.setsLabel ? (
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor: `${primary}33`,
                            color: primaryLight,
                          }}
                        >
                          {ex.setsLabel}
                        </span>
                      ) : null}
                    </div>
                    {ex.notes ? (
                      <p className="mt-0.5 text-[10px] leading-snug text-zinc-500">
                        {ex.notes}
                      </p>
                    ) : null}
                  </div>
                </button>
                );
              })}
            </div>
          );
        })}
      </div>

      {tips && tips.length > 0 ? (
        <div className="flex flex-col gap-1.5 p-3" style={{ borderTop: "1px solid var(--ink-line)" }}>
          <p className="flex items-center gap-1.5 text-xs font-semibold text-zinc-400">
            <Lightbulb className="h-3.5 w-3.5" />
            {tipsLabel}
          </p>
          {tips.map((tip, i) => (
            <div key={i} className="flex items-start gap-2">
              <div
                className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: primary }}
              />
              <span className="text-[11px] leading-relaxed text-zinc-300">{tip}</span>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  );
}
