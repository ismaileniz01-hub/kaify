"use client";

import { Activity, CalendarDays, Camera, Dumbbell, Salad, Timer, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { TRAINING_DAY_OPTIONS } from "@/components/auth/signup-wizard-steps";
import { SettingsField, SettingsGroup, SettingsPage } from "@/components/settings/SettingsKit";
import { useSavedMark } from "@/components/settings/use-saved-mark";
import { PremiumImage } from "@/components/ui/PremiumImage";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";
import { apiGet, apiPatch } from "@/lib/api/client";
import { localeFor } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { parseGenderInput } from "@/lib/profile-mapper";
import { formatHeight, formatWeight, parseHeight, parseWeight } from "@/lib/profile/body-input";
import { useSession } from "@/lib/session-context";
import type { ProfileDTO } from "@/lib/types/domain.types";
import type { ProfileUpdateInput } from "@/lib/validations/profile.schema";
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  EQUIPMENT_ACCESS_OPTIONS,
  TRAINING_HISTORY,
} from "@/lib/validations/onboarding.schema";

type Draft = {
  name: string;
  bio: string;
  city: string;
  height: string;
  weight: string;
  allergies: string;
  healthConditions: string;
  dislikedFoods: string;
};

const NOTES = [
  { key: "healthConditions", label: "onboarding.health_conditions", placeholder: "signup.wizard.health_conditions_placeholder" },
  { key: "allergies", label: "onboarding.allergies", placeholder: "signup.wizard.allergies_placeholder" },
  { key: "dislikedFoods", label: "onboarding.disliked_foods", placeholder: "signup.wizard.disliked_foods_placeholder" },
] as const;

type Choice = {
  field: "equipmentAccess" | "trainingHistory" | "trainingDaysPerWeek" | "activityLevel" | "dietaryPreference";
  icon: LucideIcon;
  tone: "kai" | "alex" | "leo" | "ember" | "maya";
  label: string;
  options: readonly (string | number)[];
  /** Translation key of one option; numbers show as they are. */
  text?: string;
};

const CHOICES: Choice[] = [
  { field: "equipmentAccess", icon: Dumbbell, tone: "alex", label: "onboarding.equipment", options: EQUIPMENT_ACCESS_OPTIONS, text: "onboarding.equipment" },
  { field: "trainingHistory", icon: Timer, tone: "kai", label: "onboarding.training_history", options: TRAINING_HISTORY, text: "onboarding.training_history" },
  { field: "trainingDaysPerWeek", icon: CalendarDays, tone: "leo", label: "signup.wizard.training_days", options: TRAINING_DAY_OPTIONS },
  { field: "activityLevel", icon: Activity, tone: "ember", label: "onboarding.activity", options: ACTIVITY_LEVELS, text: "onboarding.activity" },
  { field: "dietaryPreference", icon: Salad, tone: "maya", label: "onboarding.diet", options: DIETARY_PREFERENCES, text: "onboarding.diet" },
];

const GENDERS = ["female", "male", "prefer_not_to_say"] as const;

export default function ProfileSettingsPage() {
  const { t, lang, unit } = useLang();
  const { isAuthenticated, refreshSession, updateProfile, userProfile, profile: sessionProfile } = useSession();
  const { saved, markSaved } = useSavedMark();
  useScrollFocusedInputIntoView();

  const [profile, setProfile] = useState<ProfileDTO | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [wrong, setWrong] = useState<Partial<Record<keyof Draft, string>>>({});
  const [busy, setBusy] = useState(false);
  const [photo, setPhoto] = useState<string | null>(null);
  const [error, setError] = useState<{ text: string; load?: boolean } | null>(null);
  const [targetsMoved, setTargetsMoved] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const toDraft = useCallback(
    (from: ProfileDTO): Draft => ({
      name: from.displayName ?? "",
      bio: from.bio ?? "",
      city: from.cityName ?? "",
      height: formatHeight(from.heightCm, unit),
      weight: formatWeight(from.weightKg, unit, localeFor(lang)),
      allergies: from.healthNotes?.allergies ?? "",
      healthConditions: from.healthNotes?.healthConditions ?? "",
      dislikedFoods: from.healthNotes?.dislikedFoods ?? "",
    }),
    [lang, unit],
  );

  const load = useCallback(() => {
    if (!isAuthenticated) return;
    apiGet<ProfileDTO>("/api/profile")
      .then((next) => {
        setProfile(next);
        setDraft(toDraft(next));
        setError(null);
      })
      .catch(() => setError({ text: t("settings.load_error"), load: true }));
  }, [isAuthenticated, t, toDraft]);
  useEffect(load, [load]);

  const clean = profile ? toDraft(profile) : null;
  const dirty = Boolean(
    draft && clean && (Object.keys(clean) as (keyof Draft)[]).some((key) => draft[key].trim() !== clean[key].trim()),
  );

  const patchProfile = async (patch: Partial<ProfileUpdateInput>): Promise<ProfileDTO> => {
    const next = await apiPatch<ProfileDTO>("/api/profile", patch);
    // Older servers leave the optional blocks out of the answer.
    const merged = { ...next, healthNotes: next.healthNotes ?? profile?.healthNotes, trainingSetup: next.trainingSetup ?? profile?.trainingSetup };
    setProfile(merged);
    setTargetsMoved(Boolean(next.targetsUpdated));
    void refreshSession();
    return merged;
  };

  /** Pickers save the moment they change. */
  const pick = async (id: string, patch: Partial<ProfileUpdateInput>) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await patchProfile(patch);
      markSaved(id);
    } catch {
      setError({ text: t("profile.save_error") });
    } finally {
      setBusy(false);
    }
  };

  /** Typed text is saved together, with one button. */
  const saveText = async () => {
    if (!draft || !clean || busy) return;
    const patch: Partial<ProfileUpdateInput> = {};
    const problems: typeof wrong = {};
    const changed = (key: keyof Draft) => draft[key].trim() !== clean[key].trim();

    if (changed("name")) {
      if (draft.name.trim()) patch.displayName = draft.name.trim();
      else problems.name = t("profile.validation.name_required");
    }
    if (changed("height")) {
      const heightCm = parseHeight(draft.height, unit);
      if (heightCm) patch.heightCm = heightCm;
      else problems.height = t("profile.validation.height");
    }
    if (changed("weight")) {
      const weightKg = parseWeight(draft.weight, unit);
      if (weightKg) patch.weightKg = weightKg;
      else problems.weight = t("profile.validation.weight");
    }
    if (changed("city")) {
      if (draft.city.trim()) patch.cityName = draft.city.trim();
      else problems.city = t("profile.validation.city");
    }
    if (changed("bio")) patch.bio = draft.bio.trim();
    for (const { key } of NOTES) if (changed(key)) patch[key] = draft[key].trim();

    setWrong(problems);
    if (Object.keys(problems).length > 0) {
      document.getElementById(`profile-${Object.keys(problems)[0]}`)?.focus();
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const next = await patchProfile(patch);
      setDraft(toDraft(next));
      for (const key of Object.keys(patch)) markSaved(key);
      markSaved("text");
    } catch {
      setError({ text: t("profile.save_error") });
    } finally {
      setBusy(false);
    }
  };

  const changePhoto = (file: File | null) => {
    if (!file || !file.type.startsWith("image/") || !userProfile || busy) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      setPhoto(dataUrl);
      setBusy(true);
      setError(null);
      updateProfile({ ...userProfile, avatar: dataUrl })
        .then(() => markSaved("photo"))
        .catch(() => {
          setPhoto(null);
          setError({ text: t("profile.save_error") });
        })
        .finally(() => setBusy(false));
    };
    reader.readAsDataURL(file);
  };

  const field = (key: keyof Draft) => ({
    id: `profile-${key}`,
    value: draft?.[key] ?? "",
    disabled: !draft,
    className: "st-input st-input--field",
    "aria-invalid": wrong[key] ? true : undefined,
    "aria-describedby": wrong[key] ? `profile-${key}-error` : undefined,
    onChange: (event: { target: { value: string } }) => {
      const value = event.target.value;
      setDraft((now) => (now ? { ...now, [key]: value } : now));
      setWrong((now) => ({ ...now, [key]: undefined }));
    },
  });

  const choiceValue = (choice: Choice): string | number | null => {
    if (!profile) return null;
    if (choice.field === "equipmentAccess") return profile.equipmentAccess;
    return profile.trainingSetup?.[choice.field] ?? null;
  };

  const avatar = photo ?? sessionProfile?.avatarUrl ?? null;
  const gender = parseGenderInput(profile?.gender ?? "");

  return (
    <SettingsPage
      title={t("settings.personal")}
      error={error?.text}
      onDismissError={() => setError(null)}
      onRetry={error?.load ? load : undefined}
    >
      <section className="st-photo ink-enter">
        <button
          type="button"
          className="st-photo__button"
          disabled={busy}
          onClick={() => fileRef.current?.click()}
          aria-label={t("profile.change_photo")}
        >
          <span className="st-avatar st-avatar--big">
            {avatar ? (
              <PremiumImage
                src={avatar}
                alt=""
                width={96}
                height={96}
                className="avatar-photo h-full w-full"
                unoptimized={avatar.startsWith("data:")}
              />
            ) : (
              (userProfile?.name ?? "").trim().charAt(0).toLocaleUpperCase(lang)
            )}
          </span>
          <span className="st-photo__badge" aria-hidden>
            <Camera className="h-4 w-4" strokeWidth={2} />
          </span>
        </button>
        <input
          ref={fileRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className="sr-only"
          tabIndex={-1}
          aria-label={t("profile.change_photo")}
          onChange={(event) => {
            changePhoto(event.target.files?.[0] ?? null);
            event.target.value = "";
          }}
        />
      </section>

      <SettingsGroup title={t("settings.personal")} index={1} tone="leo">
        <SettingsField id="profile-name" label={t("profile.name")} error={wrong.name}>
          <input type="text" autoComplete="name" maxLength={80} placeholder={t("profile.placeholder_name")} {...field("name")} />
        </SettingsField>
        <div className="st-pair">
          <SettingsField
            id="profile-height"
            label={`${t("profile.field_height")} (${unit === "metric" ? "cm" : "ft, in"})`}
            error={wrong.height}
          >
            <input
              type="text"
              inputMode={unit === "metric" ? "numeric" : "text"}
              maxLength={12}
              placeholder={unit === "metric" ? "178" : "5'10\""}
              {...field("height")}
            />
          </SettingsField>
          <SettingsField
            id="profile-weight"
            label={`${t("profile.field_weight")} (${unit === "metric" ? "kg" : "lb"})`}
            error={wrong.weight}
          >
            <input type="text" inputMode="decimal" maxLength={8} placeholder={unit === "metric" ? "75" : "165"} {...field("weight")} />
          </SettingsField>
        </div>
        <SettingsField id="profile-gender" label={t("profile.field_gender")} saved={saved === "gender"}>
          <select
            id="profile-gender"
            className="st-select st-input--field"
            value={GENDERS.includes(gender as (typeof GENDERS)[number]) ? gender : "prefer_not_to_say"}
            disabled={!profile || busy}
            onChange={(event) => void pick("gender", { gender: event.target.value as ProfileUpdateInput["gender"] })}
          >
            <option value="female">{t("profile.gender_female")}</option>
            <option value="male">{t("profile.gender_male")}</option>
            <option value="prefer_not_to_say">{t("profile.gender_unspecified")}</option>
          </select>
        </SettingsField>
        <SettingsField id="profile-city" label={t("settings.city")} error={wrong.city}>
          <input type="text" autoComplete="address-level2" maxLength={100} {...field("city")} />
        </SettingsField>
        <SettingsField id="profile-bio" label={t("profile.bio")}>
          <textarea rows={2} maxLength={1000} placeholder={t("profile.placeholder_bio")} {...field("bio")} />
        </SettingsField>
      </SettingsGroup>

      <SettingsGroup
        title={t("profile.training_section")}
        index={2}
        tone="alex"
        note={targetsMoved ? <span role="status">{t("profile.targets_updated")}</span> : t("settings.training.note")}
      >
        {CHOICES.map((choice) => {
          const value = choiceValue(choice);
          return (
            <SettingsField
              key={choice.field}
              id={`profile-${choice.field}`}
              icon={choice.icon}
              tone={choice.tone}
              label={t(choice.label)}
              saved={saved === choice.field}
            >
              <select
                id={`profile-${choice.field}`}
                className="st-select st-input--field"
                value={value ?? ""}
                disabled={!profile || busy}
                onChange={(event) =>
                  void pick(choice.field, {
                    [choice.field]:
                      choice.field === "trainingDaysPerWeek" ? Number(event.target.value) : event.target.value,
                  })
                }
              >
                {value === null ? (
                  <option value="" disabled>
                    —
                  </option>
                ) : null}
                {choice.options.map((option) => (
                  <option key={option} value={option}>
                    {choice.text ? t(`${choice.text}.${option}`) : option}
                  </option>
                ))}
              </select>
            </SettingsField>
          );
        })}
        <SettingsField group id="profile-natural" label={t("profile.field_status")} saved={saved === "natural"}>
          <span className="ink-segmented st-segmented" role="group" aria-label={t("profile.field_status")} style={{ "--count": 2, "--index": profile?.isNatural === false ? 1 : 0 } as CSSProperties}>
            <span className="ink-segmented__thumb" aria-hidden />
            {[true, false].map((natural) => (
              <button
                key={String(natural)}
                type="button"
                className="ink-segmented__option"
                aria-pressed={profile ? profile.isNatural === natural : false}
                disabled={!profile || busy}
                onClick={() => {
                  if (profile && profile.isNatural !== natural) void pick("natural", { isNatural: natural });
                }}
              >
                {t(natural ? "profile.natural_badge" : "profile.enhanced_badge")}
              </button>
            ))}
          </span>
        </SettingsField>
      </SettingsGroup>

      <SettingsGroup title={t("settings.health_notes")} index={3} tone="maya" note={t("settings.health_notes.note")}>
        {NOTES.map((note) => (
          <SettingsField key={note.key} id={`profile-${note.key}`} label={t(note.label)}>
            <textarea rows={2} maxLength={500} placeholder={t(note.placeholder)} {...field(note.key)} />
          </SettingsField>
        ))}
      </SettingsGroup>

      <div className="st-savebar" data-open={dirty || saved === "text"} inert={!dirty}>
        <button
          type="button"
          data-keyboard-cta
          className="ink-button ink-button--primary"
          disabled={busy || !dirty}
          onClick={() => void saveText()}
        >
          {busy ? t("profile.saving") : saved === "text" && !dirty ? t("settings.saved") : t("profile.save_button")}
        </button>
      </div>
    </SettingsPage>
  );
}
