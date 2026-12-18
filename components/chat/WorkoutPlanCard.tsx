"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import { Check, Lightbulb, Play, RefreshCw } from "lucide-react";
import { celebrate } from "@/components/app-ui/celebrate";
import { useLang } from "@/lib/lang-context";
import { isFinished } from "@/lib/training/workout-run";
import { usePlanSwaps } from "./usePlanSwaps";

const WorkoutRunner = dynamic(
  () => import("@/components/workout/WorkoutRunner").then((module) => module.WorkoutRunner),
  { ssr: false },
);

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

  const save = (next: Set<string>) => {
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
  const toggle = (id: string) => {
    const next = new Set(done);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    save(next);
  };
  const finish = (ids: string[]) => {
    if (ids.some((id) => !done.has(id))) save(new Set([...done, ...ids]));
  };
  return { done, toggle, finish };
}

export type WorkoutPlanCardExercise = {
  name: string;
  sets?: string | number;
  reps?: string | number;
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
  const { t } = useLang();
  const { done, toggle, finish } = useWorkoutTicks(doneKey);
  const plan = usePlanSwaps(days, doneKey);
  /** The open workout: which day, and the exercise whose start button was pressed. */
  const [open, setOpen] = useState<{ day: number; exercise: string | null } | null>(null);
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
                const id = `${di}-${ei}`;
                const ticked = done.has(id);
                const planned = plan.exercises[di]?.[ei];
                const name = planned?.planned && planned.key ? t(planned.key as "library.ex.gym.bench_press") : ex.name;
                return (
                  <div key={`${ex.name}-${ei}`} className="workout-row">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={ticked}
                      onClick={() => tick(di, ei)}
                      className="workout-ex"
                      data-done={ticked || undefined}
                    >
                      <span className="workout-ex__tick" aria-hidden>
                        {ticked ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : ei + 1}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="workout-ex__name text-[13px] font-medium text-white">{name}</span>
                        {name !== ex.name ? <s className="workout-ex__meta">{ex.name}</s> : null}
                        {ex.setsLabel ? (
                          <span className="workout-ex__meta" style={{ color: primaryLight }}>
                            {ex.setsLabel}
                          </span>
                        ) : null}
                        {ex.notes ? <span className="workout-ex__meta">{ex.notes}</span> : null}
                      </span>
                    </button>
                    {ticked ? null : (
                      <span className="workout-row__actions">
                        {planned?.key ? (
                          <button
                            type="button"
                            className="workout-row__swap"
                            aria-label={`${t("workout.swap")}: ${name}`}
                            title={t("workout.swap")}
                            onClick={() => plan.swap(di, ei)}
                          >
                            <RefreshCw size={15} aria-hidden />
                          </button>
                        ) : null}
                        <button
                          type="button"
                          className="workout-row__start"
                          style={{ backgroundColor: `${primary}55` }}
                          aria-label={`${t("workout.start")}: ${name}`}
                          onClick={() => setOpen({ day: di, exercise: id })}
                        >
                          <Play size={12} fill="currentColor" aria-hidden /> {t("workout.start")}
                        </button>
                      </span>
                    )}
                  </div>
                );
              })}
              {day.exercises.length > 0 && !dayDone ? (
                <button
                  type="button"
                  className="workout-day__start"
                  style={{ backgroundColor: primary }}
                  onClick={() => setOpen({ day: di, exercise: null })}
                >
                  <Play size={15} fill="currentColor" aria-hidden /> {t("workout.start_workout")}
                </button>
              ) : null}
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

      {open && plan.exercises[open.day] ? (
        <WorkoutRunner
          source={plan.sourceOf(open.day)}
          title={[days[open.day]?.day, days[open.day]?.focus].filter(Boolean).join(" · ")}
          exercises={plan.exercises[open.day]!}
          startWith={open.exercise}
          onClose={() => setOpen(null)}
          onProgress={(run) => {
            plan.keep(open.day, run.exercises);
            finish(run.exercises.filter((exercise) => isFinished(run, exercise)).map(({ id }) => id));
          }}
        />
      ) : null}
    </div>
  );
}
