"use client";

import { useEffect, useState } from "react";
import { HeartPulse } from "lucide-react";
import { InlineAlert } from "@/components/InlineAlert";
import { apiGet, apiPatch } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import type { ProfileDTO } from "@/lib/types/domain.types";

type Notes = { allergies: string; healthConditions: string; dislikedFoods: string };

const EMPTY: Notes = { allergies: "", healthConditions: "", dislikedFoods: "" };
const FIELDS = [
  { key: "allergies", label: "onboarding.allergies", placeholder: "signup.wizard.allergies_placeholder" },
  { key: "healthConditions", label: "onboarding.health_conditions", placeholder: "signup.wizard.health_conditions_placeholder" },
  { key: "dislikedFoods", label: "onboarding.disliked_foods", placeholder: "signup.wizard.disliked_foods_placeholder" },
] as const;

/**
 * Lets the user change the allergies, health conditions and disliked foods
 * they gave at sign-up. Every coach reads these on every reply.
 */
export function HealthNotesSection() {
  const { t } = useLang();
  const [saved, setSaved] = useState<Notes | null>(null);
  const [draft, setDraft] = useState<Notes>(EMPTY);
  const [saving, setSaving] = useState(false);
  const [status, setStatus] = useState<"idle" | "saved" | "error">("idle");

  useEffect(() => {
    let cancelled = false;
    apiGet<ProfileDTO>("/api/profile")
      .then((profile) => {
        if (cancelled) return;
        const notes = profile.healthNotes ?? EMPTY;
        setSaved(notes);
        setDraft(notes);
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const dirty =
    saved !== null &&
    (draft.allergies !== saved.allergies ||
      draft.healthConditions !== saved.healthConditions ||
      draft.dislikedFoods !== saved.dislikedFoods);

  const handleSave = async () => {
    if (!dirty || saving || !saved) return;
    setSaving(true);
    setStatus("idle");
    try {
      const changed: Partial<Notes> = {};
      for (const { key } of FIELDS) {
        if (draft[key] !== saved[key]) changed[key] = draft[key].trim();
      }
      const profile = await apiPatch<ProfileDTO>("/api/profile", changed);
      const notes = profile.healthNotes ?? { ...saved, ...changed };
      setSaved(notes);
      setDraft(notes);
      setStatus("saved");
      setTimeout(() => setStatus("idle"), 2500);
    } catch {
      setStatus("error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-3 border-t border-white/8 px-6 py-6 sm:px-10" data-keyboard-scope>
      {FIELDS.map((field) => (
        <div key={field.key} className="account-info-row items-start">
          <HeartPulse className="mt-1 h-4 w-4 shrink-0 text-zinc-500" />
          <div className="min-w-0 flex-1">
            <label htmlFor={`account-${field.key}`} className="text-xs text-zinc-500">
              {t(field.label)}
            </label>
            <textarea
              id={`account-${field.key}`}
              value={draft[field.key]}
              placeholder={t(field.placeholder)}
              maxLength={500}
              rows={2}
              disabled={saved === null || saving}
              onChange={(event) =>
                setDraft((prev) => ({ ...prev, [field.key]: event.target.value }))
              }
              className="mt-1 w-full resize-none rounded-lg border border-white/10 bg-zinc-900 px-3 py-2 text-sm text-zinc-100 disabled:opacity-60"
            />
          </div>
        </div>
      ))}
      {status === "error" ? <InlineAlert variant="error" message={t("profile.save_error")} /> : null}
      {status === "saved" ? <InlineAlert variant="success" message={t("profile.save_success")} /> : null}
      <button
        type="button"
        data-keyboard-cta
        disabled={!dirty || saving}
        onClick={() => void handleSave()}
        className="account-btn account-btn--primary self-end disabled:opacity-50"
      >
        {t("profile.save_button")}
      </button>
    </div>
  );
}
