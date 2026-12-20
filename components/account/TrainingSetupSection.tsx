"use client";

import { useEffect, useState } from "react";
import { Activity, CalendarDays, Salad, Timer } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { apiGet, apiPatch } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import type { ProfileDTO } from "@/lib/types/domain.types";
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  TRAINING_HISTORY,
} from "@/lib/validations/onboarding.schema";
import { TRAINING_DAY_OPTIONS } from "@/components/auth/signup-wizard-steps";

type Setup = NonNullable<ProfileDTO["trainingSetup"]>;
type Field = "trainingHistory" | "trainingDaysPerWeek" | "activityLevel" | "dietaryPreference";

const SELECT_CLASS =
  "mt-1 w-full rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm font-medium text-zinc-100 disabled:opacity-60";

/**
 * The sign-up answers that shape the plan (training age, training days,
 * daily activity, diet), editable after sign-up. Coaches read them on every
 * reply; a change to the first three also moves the automatic calorie and
 * macro targets (a calorie goal the user typed is kept).
 */
export function TrainingSetupSection() {
  const { t } = useLang();
  const { refreshSession } = useSession();
  const [setup, setSetup] = useState<Setup | null>(null);
  const [saving, setSaving] = useState<Field | null>(null);
  const [status, setStatus] = useState<"idle" | "saved" | "targets" | "error">("idle");

  useEffect(() => {
    let cancelled = false;
    apiGet<ProfileDTO>("/api/profile")
      .then((profile) => {
        if (!cancelled && profile.trainingSetup) setSetup(profile.trainingSetup);
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!setup) return null;

  const save = async (field: Field, value: string | number) => {
    if (saving) return;
    const previous = setup;
    setSetup({ ...setup, [field]: value });
    setSaving(field);
    setStatus("idle");
    try {
      const profile = await apiPatch<ProfileDTO>("/api/profile", { [field]: value });
      if (profile.trainingSetup) setSetup(profile.trainingSetup);
      setStatus(profile.targetsUpdated ? "targets" : "saved");
      if (profile.targetsUpdated) void refreshSession();
      setTimeout(() => setStatus("idle"), 3500);
    } catch {
      setSetup(previous);
      setStatus("error");
    } finally {
      setSaving(null);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-t border-white/8 px-6 py-6 sm:px-10">
      <p className="text-xs font-medium text-zinc-500">{t("profile.training_section")}</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="account-info-row">
          <Timer className="h-4 w-4 shrink-0 text-zinc-500" />
          <div className="min-w-0 flex-1">
            <label htmlFor="account-training-history" className="text-xs text-zinc-500">
              {t("onboarding.training_history")}
            </label>
            <select
              id="account-training-history"
              value={setup.trainingHistory ?? ""}
              disabled={saving !== null}
              onChange={(event) => void save("trainingHistory", event.target.value)}
              className={SELECT_CLASS}
            >
              {setup.trainingHistory ? null : <option value="" disabled>—</option>}
              {TRAINING_HISTORY.map((value) => (
                <option key={value} value={value}>
                  {t(`onboarding.training_history.${value}` as "onboarding.training_history.none")}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="account-info-row">
          <CalendarDays className="h-4 w-4 shrink-0 text-zinc-500" />
          <div className="min-w-0 flex-1">
            <label htmlFor="account-training-days" className="text-xs text-zinc-500">
              {t("signup.wizard.training_days")}
            </label>
            <select
              id="account-training-days"
              value={setup.trainingDaysPerWeek ?? ""}
              disabled={saving !== null}
              onChange={(event) => void save("trainingDaysPerWeek", Number(event.target.value))}
              className={SELECT_CLASS}
            >
              {setup.trainingDaysPerWeek === null ? <option value="" disabled>—</option> : null}
              {TRAINING_DAY_OPTIONS.map((days) => (
                <option key={days} value={days}>
                  {days}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="account-info-row">
          <Activity className="h-4 w-4 shrink-0 text-zinc-500" />
          <div className="min-w-0 flex-1">
            <label htmlFor="account-activity" className="text-xs text-zinc-500">
              {t("onboarding.activity")}
            </label>
            <select
              id="account-activity"
              value={setup.activityLevel ?? ""}
              disabled={saving !== null}
              onChange={(event) => void save("activityLevel", event.target.value)}
              className={SELECT_CLASS}
            >
              {setup.activityLevel ? null : <option value="" disabled>—</option>}
              {ACTIVITY_LEVELS.map((level) => (
                <option key={level} value={level}>
                  {t(`onboarding.activity.${level}` as "onboarding.activity.sedentary")}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="account-info-row">
          <Salad className="h-4 w-4 shrink-0 text-zinc-500" />
          <div className="min-w-0 flex-1">
            <label htmlFor="account-diet" className="text-xs text-zinc-500">
              {t("onboarding.diet")}
            </label>
            <select
              id="account-diet"
              value={setup.dietaryPreference ?? ""}
              disabled={saving !== null}
              onChange={(event) => void save("dietaryPreference", event.target.value)}
              className={SELECT_CLASS}
            >
              {setup.dietaryPreference ? null : <option value="" disabled>—</option>}
              {DIETARY_PREFERENCES.map((pref) => (
                <option key={pref} value={pref}>
                  {t(`onboarding.diet.${pref}` as "onboarding.diet.omnivore")}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>
      {status === "targets" ? (
        <InlineAlert variant="success" message={t("profile.targets_updated")} />
      ) : status === "saved" ? (
        <InlineAlert variant="success" message={t("profile.save_success")} />
      ) : status === "error" ? (
        <InlineAlert variant="error" message={t("profile.save_error")} />
      ) : null}
    </div>
  );
}
