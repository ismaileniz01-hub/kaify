"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { ArrowRight, BedDouble, CircleSlash, Dumbbell, House, TrendingDown } from "lucide-react";
import { apiGet, apiPost } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { InlineAlert } from "@/components/InlineAlert";
import type { WorkoutPlanDTO } from "@/lib/training/plan-dto";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { errorToMessage } from "@/lib/i18n/api-error";

const MARK_ICONS = { rest: BedDouble, missed: CircleSlash, deload: TrendingDown } as const;

export function WorkoutPlanCard() {
  const { t } = useLang();
  const [plan, setPlan] = useState<WorkoutPlanDTO | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiGet<{ plan: WorkoutPlanDTO | null }>("/api/workout/plan");
      setPlan(data.plan);
      setError(null);
    } catch (err) {
      setPlan(null);
      setError(errorToMessage(err, t) || t("workout.plan_error"));
    }
  }, [t]);

  useOfflineRetry(load);

  useEffect(() => {
    void load();
  }, [load]);

  if (!plan || !plan.available) return null;

  const apply = async (slug: string) => {
    setBusy(true);
    setError(null);
    try {
      const data = await apiPost<{ plan: WorkoutPlanDTO }>("/api/workout/plan", {
        templateSlug: slug,
      });
      setPlan(data.plan);
    } catch (err) {
      setError(errorToMessage(err, t) || t("workout.plan_error"));
    } finally {
      setBusy(false);
    }
  };

  const mark = async (status: "rest" | "missed" | "deload") => {
    setBusy(true);
    setError(null);
    try {
      await apiPost("/api/workout/session", { status });
      await load();
    } catch (err) {
      setError(errorToMessage(err, t) || t("workout.plan_error"));
    } finally {
      setBusy(false);
    }
  };

  const swap = async (fromKey: string, toKey: string) => {
    setBusy(true);
    setError(null);
    try {
      const data = await apiPost<{ plan: WorkoutPlanDTO }>("/api/workout/swap", {
        fromKey,
        toKey,
      });
      setPlan(data.plan);
    } catch (err) {
      setError(errorToMessage(err, t) || t("workout.plan_error"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="ink-panel lb-plan ink-enter" style={{ "--i": 2 } as CSSProperties} aria-labelledby="lb-plan-title">
      <header className="lb-plan__head">
        <span className="ink-dot" data-coach="alex" aria-hidden />
        <p className="ink-meta">{t("workout.today")}</p>
      </header>
      <h2 id="lb-plan-title" className="ink-heading mt-1">
        {t(plan.titleKey as "workout.no_plan")}
      </h2>
      {plan.id ? (
        <p className="ink-meta mt-0.5">
          {t(
            plan.status === "deload"
              ? "workout.status.deload"
              : "workout.status.active",
          )}
        </p>
      ) : null}

      {error ? (
        <InlineAlert className="mt-3" variant="error" message={error} />
      ) : null}

      {plan.today.length > 0 ? (
        <ol className="lb-plan__list">
          {plan.today.map((item) => {
            const swaps = item.substitutes;
            return (
              <li key={`${item.exerciseKey}-${item.sortOrder}`} className="lb-plan__item">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="lb-exercise__name">
                    {t(item.exerciseKey as "library.ex.gym.bench_press")}
                  </p>
                  <p className="lb-plan__dose">
                    {item.targetSets}×{item.targetReps}
                    {item.loadKg > 0 ? ` · ${item.loadKg} kg` : ""}
                  </p>
                </div>
                {swaps.length > 0 ? (
                  <label className="lb-field mt-2">
                    <span className="sr-only">{t("workout.swap")}</span>
                    <select
                      className="lb-input"
                      disabled={busy}
                      defaultValue=""
                      onChange={(event) => {
                        const next = event.target.value;
                        if (next) void swap(item.exerciseKey, next);
                        event.target.value = "";
                      }}
                    >
                      <option value="">{t("workout.swap")}</option>
                      {swaps.map((key) => (
                        <option key={key} value={key}>
                          {t(key as "library.ex.gym.bench_press")}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : (
        <p className="ink-label mt-3">
          {t(plan.restDay ? "workout.rest_day" : "workout.choose_template")}
        </p>
      )}

      {plan.id ? (
        <div className="lb-plan__marks">
          {(["rest", "missed", "deload"] as const).map((status) => {
            const Icon = MARK_ICONS[status];
            return (
              <button
                key={status}
                type="button"
                disabled={busy}
                onClick={() => void mark(status)}
                className="ink-button lb-plan__mark"
                data-mark={status}
              >
                <Icon className="h-4 w-4" aria-hidden />
                {t(`workout.${status}`)}
              </button>
            );
          })}
        </div>
      ) : null}

      {plan.templates.length > 0 ? (
        <div className="lb-plan__templates">
          <p className="ink-kicker">{t("workout.program_title")}</p>
          {plan.templates.map((template) => {
            const PlaceIcon = template.place === "home" ? House : Dumbbell;
            return (
              <button
                key={template.slug}
                type="button"
                disabled={busy}
                onClick={() => void apply(template.slug)}
                className="lb-tpl"
                data-place={template.place}
                data-primary={plan.id ? undefined : ""}
              >
                <span className="lb-tpl__icon" aria-hidden>
                  <PlaceIcon className="h-5 w-5" />
                </span>
                <span className="lb-tpl__text">
                  <span className="lb-tpl__place">{t(template.place === "home" ? "library.home" : "library.gym")}</span>
                  <span className="lb-tpl__title">{t(template.titleKey as "workout.template.gym_full")}</span>
                </span>
                <span className="lb-tpl__cta">
                  {t("workout.apply")}
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden />
                </span>
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
