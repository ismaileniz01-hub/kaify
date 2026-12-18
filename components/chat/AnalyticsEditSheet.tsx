"use client";

import { useId, useState } from "react";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { useLang } from "@/lib/lang-context";
import type {
  ChatConfirmationPayload,
  ConfirmationEdit,
} from "@/lib/analytics/confirmation-payload";
import { confirmationKind } from "@/lib/analytics/confirmation-client";

function initial(value: number | undefined, digits = 0): string {
  if (value == null || !Number.isFinite(value)) return "";
  const f = 10 ** digits;
  return String(Math.round(value * f) / f);
}

function parse(value: string): number | undefined {
  const trimmed = value.trim().replace(",", ".");
  if (!trimmed) return undefined;
  const n = Number(trimmed);
  return Number.isFinite(n) && n >= 0 ? n : undefined;
}

type Field = {
  key: string;
  label: string;
  value: string;
  set: (v: string) => void;
  decimal?: boolean;
};

/**
 * Full edit form for a pending analytics card: meal macros for Maya,
 * water amount, or the workout count and calories burned for Alex.
 */
export function AnalyticsEditSheet({
  card,
  busy,
  errorKey,
  onCancel,
  onSave,
}: {
  card: ChatConfirmationPayload;
  busy: boolean;
  errorKey: string | null;
  onCancel: () => void;
  onSave: (edit: ConfirmationEdit) => void;
}) {
  const { t } = useLang();
  const titleId = useId();
  const kind = confirmationKind(card);
  const [calories, setCalories] = useState(initial(card.calories));
  const [protein, setProtein] = useState(initial(card.protein));
  const [carbs, setCarbs] = useState(initial(card.carbs));
  const [fat, setFat] = useState(initial(card.fat));
  const [water, setWater] = useState(initial(card.waterLiters, 2));
  const [workouts, setWorkouts] = useState(initial(card.workoutsCompleted ?? 1));
  const [burned, setBurned] = useState(initial(card.caloriesBurned));
  const [invalid, setInvalid] = useState(false);

  const fields: Field[] =
    kind === "meal"
      ? [
          { key: "calories", label: t("analytics.confirm.calories"), value: calories, set: setCalories },
          { key: "protein", label: t("analytics.confirm.protein"), value: protein, set: setProtein },
          { key: "carbs", label: t("analytics.confirm.carbs"), value: carbs, set: setCarbs },
          { key: "fat", label: t("analytics.confirm.fat"), value: fat, set: setFat },
        ]
      : kind === "water"
        ? [{ key: "water", label: t("analytics.confirm.water"), value: water, set: setWater, decimal: true }]
        : [
            { key: "workouts", label: t("analytics.confirm.workouts"), value: workouts, set: setWorkouts },
            { key: "burned", label: t("analytics.confirm.burned"), value: burned, set: setBurned },
          ];

  const buildEdit = (): ConfirmationEdit | null => {
    if (kind === "meal") {
      const kcal = parse(calories);
      if (kcal == null || kcal <= 0 || kcal > 6000) return null;
      return {
        kind: "meal",
        calories: kcal,
        protein: parse(protein),
        carbs: parse(carbs),
        fat: parse(fat),
      };
    }
    if (kind === "water") {
      const liters = parse(water);
      if (liters == null || liters <= 0 || liters > 10) return null;
      return { kind: "water", waterLiters: liters };
    }
    const count = parse(workouts);
    const kcal = parse(burned);
    if (count != null && (count < 1 || count > 5)) return null;
    if (kcal != null && kcal > 5000) return null;
    if (count == null && kcal == null) return null;
    return {
      kind: "workout",
      workoutsCompleted: count != null ? Math.round(count) : undefined,
      caloriesBurned: kcal != null ? Math.round(kcal) : undefined,
    };
  };

  const submit = () => {
    const edit = buildEdit();
    if (!edit) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    onSave(edit);
  };

  const titleKey =
    kind === "meal"
      ? "analytics.confirm.edit_title_meal"
      : kind === "water"
        ? "analytics.confirm.edit_title_water"
        : "analytics.confirm.edit_title_workout";

  return (
    <MotionDialog
      open
      onClose={busy ? undefined : onCancel}
      labelledBy={titleId}
      variant="sheet"
      className="z-[70]"
      panelClassName="an-sheet w-full max-w-md sm:rounded-2xl"
    >
      <div className="an-sheet__body" data-keyboard-scope>
        <div className="an-sheet__head">
          <h2 id={titleId} className="ink-heading">
            {t(titleKey)}
          </h2>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-3">
          {fields.map((field) => (
            <label key={field.key} className="text-[12px] text-zinc-400">
              {field.label}
              <input
                type="number"
                inputMode={field.decimal ? "decimal" : "numeric"}
                step={field.decimal ? "0.05" : "1"}
                min="0"
                value={field.value}
                onChange={(e) => field.set(e.target.value)}
                className="mt-1 w-full rounded-md bg-black/40 px-2 py-2 text-sm text-white"
              />
            </label>
          ))}
        </div>
        {invalid ? (
          <p className="mt-3 text-xs text-red-300" role="alert">
            {t("analytics.confirm.err_invalid")}
          </p>
        ) : errorKey ? (
          <p className="mt-3 text-xs text-red-300" role="alert">
            {t(errorKey)}
          </p>
        ) : null}
        <div className="mt-4 flex gap-2">
          <button
            type="button"
            data-keyboard-cta
            disabled={busy}
            onClick={submit}
            className="flex-1 rounded-lg bg-emerald-600/80 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          >
            {t("analytics.confirm.save")}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onCancel}
            className="flex-1 rounded-lg border border-white/15 py-2.5 text-sm font-medium text-zinc-300 disabled:opacity-50"
          >
            {t("analytics.confirm.cancel")}
          </button>
        </div>
      </div>
    </MotionDialog>
  );
}
