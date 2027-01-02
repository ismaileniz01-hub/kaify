"use client";

/**
 * The step panels of SignupWizard, split out of it (K-110). The wizard
 * keeps all state and passes it in one SignupStepProps object.
 */
import { useMemo, type Dispatch, type SetStateAction } from "react";
import { Leaf, Mail, Sparkles, User } from "lucide-react";
import { LegalConsentCheckbox } from "@/components/auth/AuthModeToggle";
import { isEmail } from "@/components/auth/SignupOpening";
import { AppleMark, GoogleMark } from "@/components/auth/provider-marks";
import { HealthConsentChecks } from "@/components/consent/HealthConsentChecks";
import type { SocialProvider } from "@/lib/auth/social-email";
import { countryOptions } from "@/lib/country-names";
import { useLang } from "@/lib/lang-context";
import { maximumBirthDateForMinimumAge, meetsMinimumAge } from "@/lib/compliance/age";
import {
  ACTIVITY_LEVELS,
  DIETARY_PREFERENCES,
  EQUIPMENT_ACCESS_OPTIONS,
  GENDERS,
  TRAINING_HISTORY,
  type ActivityLevel,
  type DietaryPreference,
  type EquipmentAccess,
  type Gender,
  type TrainingHistory,
} from "@/lib/validations/onboarding.schema";

export const TRAINING_DAY_OPTIONS = [0, 1, 2, 3, 4, 5, 6, 7] as const;

export type UnitSystem = "metric" | "imperial";

export type SignupStepProps = {
  fid: (name: string) => string;
  t: (key: string, params?: Record<string, string | number>) => string;
  displayName: string;
  setDisplayName: Dispatch<SetStateAction<string>>;
  canContinue: boolean;
  goNext: () => Promise<void>;
  error: string | null;
  errorId: string;
  setGender: Dispatch<SetStateAction<Gender | null>>;
  /** Null until the user picks one: no answer is filled in for them. */
  gender: Gender | null;
  genderLabel: (g: Gender) => string;
  birthDate: string;
  setBirthDate: Dispatch<SetStateAction<string>>;
  setError: Dispatch<SetStateAction<string | null>>;
  countryCode: string;
  setCountryCode: Dispatch<SetStateAction<string>>;
  setUnitSystem: Dispatch<SetStateAction<UnitSystem>>;
  unitSystem: UnitSystem;
  heightCm: string;
  setHeightCm: Dispatch<SetStateAction<string>>;
  weightKg: string;
  setWeightKg: Dispatch<SetStateAction<string>>;
  heightFt: string;
  setHeightFt: Dispatch<SetStateAction<string>>;
  heightIn: string;
  setHeightIn: Dispatch<SetStateAction<string>>;
  weightLbs: string;
  setWeightLbs: Dispatch<SetStateAction<string>>;
  setActivityLevel: Dispatch<SetStateAction<ActivityLevel>>;
  activityLevel: ActivityLevel;
  activityLabel: (level: ActivityLevel) => string;
  setTrainingDaysPerWeek: Dispatch<SetStateAction<number>>;
  trainingDaysPerWeek: number;
  setEquipmentAccess: Dispatch<SetStateAction<EquipmentAccess>>;
  equipmentAccess: EquipmentAccess;
  equipmentLabel: (value: EquipmentAccess) => string;
  setTrainingHistory: Dispatch<SetStateAction<TrainingHistory | null>>;
  trainingHistory: TrainingHistory | null;
  trainingHistoryLabel: (value: TrainingHistory) => string;
  setIsNatural: Dispatch<SetStateAction<boolean>>;
  isNatural: boolean;
  setDietaryPreference: Dispatch<SetStateAction<DietaryPreference>>;
  dietaryPreference: DietaryPreference;
  dietLabel: (pref: DietaryPreference) => string;
  allergies: string;
  setAllergies: Dispatch<SetStateAction<string>>;
  dislikedFoods: string;
  setDislikedFoods: Dispatch<SetStateAction<string>>;
  healthConditions: string;
  setHealthConditions: Dispatch<SetStateAction<string>>;
  bio: string;
  setBio: Dispatch<SetStateAction<string>>;
  referralCodeInput: string;
  setReferralCodeInput: Dispatch<SetStateAction<string>>;
  healthConsent: boolean;
  aiConsent: boolean;
  setHealthConsent: Dispatch<SetStateAction<boolean>>;
  setAiConsent: Dispatch<SetStateAction<boolean>>;
  continueWithProvider: (provider: SocialProvider) => Promise<void>;
  busy: boolean;
  email: string;
  setEmail: Dispatch<SetStateAction<string>>;
  legalAccepted: boolean;
  setLegalAccepted: Dispatch<SetStateAction<boolean>>;
};

export function SignupAboutStep({
  fid,
  t,
  displayName,
  setDisplayName,
  canContinue,
  goNext,
  error,
  errorId,
  setGender,
  gender,
  genderLabel,
  birthDate,
  setBirthDate,
  setError,
  countryCode,
  setCountryCode,
}: SignupStepProps) {
  const { lang, textsReady } = useLang();
  // Some languages bring their country names together with their texts.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const countries = useMemo(() => countryOptions(lang), [lang, textsReady]);
  return (
    <div className="flex flex-col gap-4">
      <div className="signup-wizard-input-wrap">
        <label htmlFor={fid("name")} className="sr-only">
          {t("onboarding.name")}
        </label>
        <User className="signup-wizard-input-icon" aria-hidden />
        <input
          id={fid("name")}
          type="text"
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && canContinue && void goNext()}
          placeholder={t("onboarding.name_placeholder")}
          autoComplete="name"
          maxLength={80}
          autoFocus
          className="signup-wizard-input signup-wizard-input--lg"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </div>
      <div className="signup-wizard-options">
        {GENDERS.map((g) => (
          <button
            key={g}
            type="button"
            onClick={() => setGender(g)}
            aria-pressed={gender === g}
            className={`signup-wizard-option ${
              gender === g ? "signup-wizard-option--active" : ""
            }`}
          >
            {genderLabel(g)}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("birth")} className="signup-field-label">
          {t("onboarding.birth_date")}
        </label>
        <input
          id={fid("birth")}
          type="date"
          value={birthDate}
          max={maximumBirthDateForMinimumAge()}
          onChange={(e) => {
            const value = e.target.value;
            setBirthDate(value);
            if (value && !meetsMinimumAge(value)) {
              setError(t("signup.wizard.birth.underage"));
            } else {
              setError(null);
            }
          }}
          className="signup-wizard-field text-base"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("country")} className="signup-field-label">
          {t("onboarding.country")}
        </label>
        <select
          id={fid("country")}
          value={countryCode}
          onChange={(e) => setCountryCode(e.target.value)}
          className="signup-wizard-field text-base"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        >
          <option value="" className="bg-zinc-900">
            {t("signup.wizard.country_placeholder")}
          </option>
          {countries.map((country) => (
            <option key={country.code} value={country.code} className="bg-zinc-900">
              {country.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

export function SignupBodyStep({
  t,
  setUnitSystem,
  unitSystem,
  fid,
  heightCm,
  setHeightCm,
  error,
  errorId,
  weightKg,
  setWeightKg,
  heightFt,
  setHeightFt,
  heightIn,
  setHeightIn,
  weightLbs,
  setWeightLbs,
}: SignupStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="signup-unit-toggle" role="group" aria-label={t("signup.wizard.units.label")}>
        <button
          type="button"
          onClick={() => setUnitSystem("metric")}
          aria-pressed={unitSystem === "metric"}
          className={`signup-unit-toggle__btn ${
            unitSystem === "metric" ? "signup-unit-toggle__btn--active" : ""
          }`}
        >
          {t("signup.wizard.units.metric")}
        </button>
        <button
          type="button"
          onClick={() => setUnitSystem("imperial")}
          aria-pressed={unitSystem === "imperial"}
          className={`signup-unit-toggle__btn ${
            unitSystem === "imperial" ? "signup-unit-toggle__btn--active" : ""
          }`}
        >
          {t("signup.wizard.units.imperial")}
        </button>
      </div>

      {unitSystem === "metric" ? (
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2">
            <label htmlFor={fid("height-cm")} className="signup-field-label text-center">
              {t("signup.wizard.height_cm")}
            </label>
            <input
              id={fid("height-cm")}
              type="number"
              inputMode="numeric"
              value={heightCm}
              onChange={(e) => setHeightCm(e.target.value)}
              placeholder={t("onboarding.height_placeholder")}
              autoFocus
              className="signup-wizard-field signup-wizard-field--center text-lg"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={fid("weight-kg")} className="signup-field-label text-center">
              {t("signup.wizard.weight_kg")}
            </label>
            <input
              id={fid("weight-kg")}
              type="number"
              inputMode="decimal"
              value={weightKg}
              onChange={(e) => setWeightKg(e.target.value)}
              placeholder={t("onboarding.weight_placeholder")}
              className="signup-wizard-field signup-wizard-field--center text-lg"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-2">
              <label htmlFor={fid("height-ft")} className="signup-field-label text-center">
                {t("signup.wizard.height_ft")}
              </label>
              <input
                id={fid("height-ft")}
                type="number"
                inputMode="numeric"
                min={1}
                max={9}
                value={heightFt}
                onChange={(e) => setHeightFt(e.target.value)}
                placeholder="5"
                autoFocus
                className="signup-wizard-field signup-wizard-field--center text-lg"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
            </div>
            <div className="flex flex-col gap-2">
              <label htmlFor={fid("height-in")} className="signup-field-label text-center">
                {t("signup.wizard.height_in")}
              </label>
              <input
                id={fid("height-in")}
                type="number"
                inputMode="numeric"
                min={0}
                max={11}
                value={heightIn}
                onChange={(e) => setHeightIn(e.target.value)}
                placeholder="10"
                className="signup-wizard-field signup-wizard-field--center text-lg"
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? errorId : undefined}
              />
            </div>
          </div>
          <div className="flex flex-col gap-2">
            <label htmlFor={fid("weight-lbs")} className="signup-field-label text-center">
              {t("signup.wizard.weight_lbs")}
            </label>
            <input
              id={fid("weight-lbs")}
              type="number"
              inputMode="decimal"
              value={weightLbs}
              onChange={(e) => setWeightLbs(e.target.value)}
              placeholder="165"
              className="signup-wizard-field signup-wizard-field--center text-lg"
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function SignupActivityStep({
  setActivityLevel,
  activityLevel,
  activityLabel,
  fid,
  t,
  setTrainingDaysPerWeek,
  trainingDaysPerWeek,
  setEquipmentAccess,
  equipmentAccess,
  equipmentLabel,
}: SignupStepProps) {
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        {ACTIVITY_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setActivityLevel(level)}
            aria-pressed={activityLevel === level}
            className={`signup-wizard-option signup-wizard-option--row ${
              activityLevel === level ? "signup-wizard-option--active" : ""
            }`}
          >
            {activityLabel(level)}
          </button>
        ))}
      </div>
      <div className="flex flex-col gap-2">
        <label id={fid("training-label")} className="signup-field-label text-center">
          {t("signup.wizard.training_days")}
        </label>
        <div
          className="grid grid-cols-4 gap-2"
          role="group"
          aria-labelledby={fid("training-label")}
        >
          {TRAINING_DAY_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setTrainingDaysPerWeek(days)}
              aria-pressed={trainingDaysPerWeek === days}
              className={`signup-wizard-option ${
                trainingDaysPerWeek === days
                  ? "signup-wizard-option--active"
                  : ""
              }`}
            >
              {days}
            </button>
          ))}
        </div>
        <p id={fid("training-hint")} className="text-center text-[11px] text-zinc-500">
          {t("signup.wizard.training_days_hint")}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        <label id={fid("equipment-label")} className="signup-field-label text-center">
          {t("onboarding.equipment")}
        </label>
        <div
          className="grid grid-cols-3 gap-2"
          role="group"
          aria-labelledby={fid("equipment-label")}
        >
          {EQUIPMENT_ACCESS_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setEquipmentAccess(value)}
              aria-pressed={equipmentAccess === value}
              className={`signup-wizard-option ${
                equipmentAccess === value
                  ? "signup-wizard-option--active"
                  : ""
              }`}
            >
              {equipmentLabel(value)}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SignupBackgroundStep({
  setTrainingHistory,
  trainingHistory,
  trainingHistoryLabel,
  setIsNatural,
  isNatural,
  t,
}: SignupStepProps) {
  return (
    <div className="flex flex-col gap-4">
      {/* How long, not a self-rated level: it sets Alex's volume and progression. */}
      <p className="signup-field-label">{t("onboarding.training_history")}</p>
      <div className="flex flex-col gap-2" role="group" aria-label={t("onboarding.training_history")}>
        {TRAINING_HISTORY.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => setTrainingHistory(value)}
            aria-pressed={trainingHistory === value}
            className={`signup-wizard-option signup-wizard-option--row ${
              trainingHistory === value ? "signup-wizard-option--active" : ""
            }`}
          >
            {trainingHistoryLabel(value)}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => setIsNatural(true)}
          aria-pressed={isNatural}
          className={`signup-wizard-option signup-wizard-option--tile ${
            isNatural
              ? "signup-wizard-option--active signup-wizard-option--natural"
              : ""
          }`}
        >
          <Leaf className="h-6 w-6" />
          <span>{t("onboarding.natural")}</span>
        </button>
        <button
          type="button"
          onClick={() => setIsNatural(false)}
          aria-pressed={!isNatural}
          className={`signup-wizard-option signup-wizard-option--tile ${
            !isNatural
              ? "signup-wizard-option--active signup-wizard-option--enhanced"
              : ""
          }`}
        >
          <Sparkles className="h-6 w-6" />
          <span>{t("onboarding.enhanced")}</span>
        </button>
      </div>
    </div>
  );
}

export function SignupNutritionStep({
  t,
  setDietaryPreference,
  dietaryPreference,
  dietLabel,
  fid,
  allergies,
  setAllergies,
  dislikedFoods,
  setDislikedFoods,
  healthConditions,
  setHealthConditions,
  bio,
  setBio,
  referralCodeInput,
  setReferralCodeInput,
  error,
  errorId,
  healthConsent,
  aiConsent,
  setHealthConsent,
  setAiConsent,
}: SignupStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <label className="signup-field-label">{t("onboarding.diet")}</label>
        <div className="grid grid-cols-2 gap-2">
          {DIETARY_PREFERENCES.map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => setDietaryPreference(pref)}
              aria-pressed={dietaryPreference === pref}
              className={`signup-wizard-option ${
                dietaryPreference === pref
                  ? "signup-wizard-option--active"
                  : ""
              }`}
            >
              {dietLabel(pref)}
            </button>
          ))}
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("allergies")} className="signup-field-label">
          {t("signup.wizard.allergies")}
        </label>
        <textarea
          id={fid("allergies")}
          value={allergies}
          onChange={(e) => setAllergies(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder={t("signup.wizard.allergies_placeholder")}
          className="signup-wizard-field resize-none text-sm"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("disliked")} className="signup-field-label">
          {t("signup.wizard.disliked_foods")}
        </label>
        <textarea
          id={fid("disliked")}
          value={dislikedFoods}
          onChange={(e) => setDislikedFoods(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder={t("signup.wizard.disliked_foods_placeholder")}
          className="signup-wizard-field resize-none text-sm"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("health")} className="signup-field-label">
          {t("signup.wizard.health_conditions")}
        </label>
        <textarea
          id={fid("health")}
          value={healthConditions}
          onChange={(e) => setHealthConditions(e.target.value)}
          rows={2}
          maxLength={500}
          placeholder={t("signup.wizard.health_conditions_placeholder")}
          className="signup-wizard-field resize-none text-sm"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("bio")} className="signup-field-label">
          {t("onboarding.bio")}
        </label>
        <textarea
          id={fid("bio")}
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={3}
          maxLength={1000}
          placeholder={t("onboarding.bio_placeholder")}
          className="signup-wizard-field resize-none text-sm"
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={fid("referral")} className="signup-field-label">
          {t("signup.wizard.referral.title")}
        </label>
        <input
          id={fid("referral")}
          type="text"
          inputMode="text"
          autoCapitalize="characters"
          autoCorrect="off"
          spellCheck={false}
          maxLength={20}
          value={referralCodeInput}
          onChange={(e) =>
            setReferralCodeInput(e.target.value.toUpperCase())
          }
          placeholder={t("signup.wizard.referral.placeholder")}
          className="signup-wizard-field font-mono text-base tracking-wider uppercase"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : fid("referral-hint")}
        />
        <p id={fid("referral-hint")} className="text-[11px] text-zinc-500">
          {t("signup.wizard.referral.hint")}
        </p>
      </div>
      <HealthConsentChecks
        health={healthConsent}
        ai={aiConsent}
        onHealthChange={setHealthConsent}
        onAiChange={setAiConsent}
      />
    </div>
  );
}

export function SignupEmailStep({
  continueWithProvider,
  busy,
  t,
  fid,
  email,
  setEmail,
  canContinue,
  goNext,
  error,
  errorId,
  legalAccepted,
  setLegalAccepted,
  setError,
}: SignupStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2">
        <button
          type="button"
          onClick={() => void continueWithProvider("apple")}
          disabled={busy}
          className="join-provider join-provider--apple"
        >
          <AppleMark />
          {t("signup.social.apple")}
        </button>
        <button
          type="button"
          onClick={() => void continueWithProvider("google")}
          disabled={busy}
          className="join-provider"
        >
          <GoogleMark />
          {t("signup.social.google")}
        </button>
      </div>
      <p className="join-or">{t("signup.social.or")}</p>
      <div className="signup-wizard-input-wrap">
        <label htmlFor={fid("email")} className="sr-only">
          {t("login.email_placeholder")}
        </label>
        <Mail className="signup-wizard-input-icon" aria-hidden />
        <input
          id={fid("email")}
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && canContinue && void goNext()}
          placeholder={t("login.email_placeholder")}
          autoComplete="email"
          autoFocus
          className="signup-wizard-input"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
        />
        <svg className="join-okay" data-on={isEmail(email)} viewBox="0 0 24 24" aria-hidden>
          <path d="M5 12.5l4.6 4.6L19 7.5" pathLength={1} />
        </svg>
      </div>
      <div className="join-legal" data-missing={error === t("signup.social.need_terms")}>
        <LegalConsentCheckbox
          checked={legalAccepted}
          onChange={(accepted) => {
            setLegalAccepted(accepted);
            if (accepted) setError(null);
          }}
        />
      </div>
    </div>
  );
}
