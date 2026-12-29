"use client";

/**
 * The step panels of SignupWizard, split out of it (K-110). The wizard
 * keeps all state and passes it in one SignupStepProps object.
 */
import { useMemo, useRef, type ChangeEvent, type Dispatch, type SetStateAction } from "react";
import { LegalConsentCheckbox } from "@/components/auth/LegalConsentCheckbox";
import { ValidIcon } from "@/components/kai-stage/icons";
import { useKai } from "@/components/kai-stage/KaiStage";
import { HealthConsentChecks } from "@/components/consent/HealthConsentChecks";
import type { SocialProvider } from "@/lib/auth/social-email";
import { countryOptions } from "@/lib/country-names";
import { useLang } from "@/lib/lang-context";
import { maximumBirthDateForMinimumAge, meetsMinimumAge } from "@/lib/compliance/age";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";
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

type FieldProps = {
  id: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  errorId?: string;
};

/** Points a field at the message under the form while there is one. */
const fault = (error?: string | null, errorId?: string) =>
  error ? { "aria-invalid": true, "aria-describedby": errorId } : {};

/** A number with its unit in the label: height, weight. */
function NumberField({
  id,
  label,
  value,
  onChange,
  error,
  errorId,
  ...input
}: FieldProps & { inputMode?: "numeric" | "decimal"; placeholder: string; min?: number; max?: number }) {
  return (
    <div className="f su-up su-number">
      <input
        id={id}
        type="number"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...input}
        {...fault(error, errorId)}
      />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

/** A few lines of free text. */
function NoteField({
  id,
  label,
  value,
  onChange,
  ...input
}: FieldProps & { rows: number; maxLength: number; placeholder: string }) {
  return (
    <div className="f su-up su-area">
      <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} {...input} />
      <label htmlFor={id}>{label}</label>
    </div>
  );
}

export function SignupAboutStep({
  fid,
  t,
  displayName,
  setDisplayName,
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
  const { lang } = useLang();
  const kai = useKai();
  const countries = useMemo(() => countryOptions(lang), [lang]);
  const changeBirthDate = (e: ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    setBirthDate(value);
    setError(value && !meetsMinimumAge(value) ? t("signup.wizard.birth.underage") : null);
  };
  return (
    <div className="su-stack">
      <div className={`f${displayName.trim() ? " valid" : ""}`}>
        <input
          id={fid("name")}
          type="text"
          value={displayName}
          onChange={(e) => {
            setDisplayName(e.target.value);
            kai.typed();
          }}
          placeholder=" "
          autoComplete="name"
          maxLength={80}
          {...fault(error, errorId)}
        />
        <label htmlFor={fid("name")}>{t("onboarding.name")}</label>
        <ValidIcon />
      </div>
      <div className="su-group" role="group" aria-labelledby={fid("gender")}>
        <p id={fid("gender")} className="su-label">
          {t("onboarding.gender")}
        </p>
        <div className="su-opts su-opts--two">
          {GENDERS.map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGender(g)}
              aria-pressed={gender === g}
              className="su-opt"
            >
              {genderLabel(g)}
            </button>
          ))}
        </div>
      </div>
      <div className="su-pair">
        <div className="f su-up">
          <input
            id={fid("birth")}
            type="date"
            value={birthDate}
            max={maximumBirthDateForMinimumAge()}
            onChange={changeBirthDate}
            autoComplete="bday"
            {...fault(error, errorId)}
          />
          <label htmlFor={fid("birth")}>{t("onboarding.birth_date")}</label>
        </div>
        <div className="f su-up su-select">
          <select
            id={fid("country")}
            value={countryCode}
            onChange={(e) => setCountryCode(e.target.value)}
            autoComplete="country"
            {...fault(error, errorId)}
          >
            <option value="">{t("signup.wizard.country_placeholder")}</option>
            {countries.map((country) => (
              <option key={country.code} value={country.code}>
                {country.name}
              </option>
            ))}
          </select>
          <label htmlFor={fid("country")}>{t("onboarding.country")}</label>
        </div>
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
  const shared = { error, errorId };
  return (
    <div className="su-stack">
      <div className="su-units" role="group" aria-label={t("signup.wizard.units.label")}>
        <button
          type="button"
          onClick={() => setUnitSystem("metric")}
          aria-pressed={unitSystem === "metric"}
        >
          {t("signup.wizard.units.metric")}
        </button>
        <button
          type="button"
          onClick={() => setUnitSystem("imperial")}
          aria-pressed={unitSystem === "imperial"}
        >
          {t("signup.wizard.units.imperial")}
        </button>
      </div>

      {unitSystem === "metric" ? (
        <div className="su-pair">
          <NumberField
            {...shared}
            id={fid("height-cm")}
            label={t("signup.wizard.height_cm")}
            inputMode="numeric"
            value={heightCm}
            onChange={setHeightCm}
            placeholder={t("onboarding.height_placeholder")}
          />
          <NumberField
            {...shared}
            id={fid("weight-kg")}
            label={t("signup.wizard.weight_kg")}
            inputMode="decimal"
            value={weightKg}
            onChange={setWeightKg}
            placeholder={t("onboarding.weight_placeholder")}
          />
        </div>
      ) : (
        <>
          <div className="su-pair">
            <NumberField
              {...shared}
              id={fid("height-ft")}
              label={t("signup.wizard.height_ft")}
              inputMode="numeric"
              min={1}
              max={9}
              value={heightFt}
              onChange={setHeightFt}
              placeholder="5"
            />
            <NumberField
              {...shared}
              id={fid("height-in")}
              label={t("signup.wizard.height_in")}
              inputMode="numeric"
              min={0}
              max={11}
              value={heightIn}
              onChange={setHeightIn}
              placeholder="10"
            />
          </div>
          <NumberField
            {...shared}
            id={fid("weight-lbs")}
            label={t("signup.wizard.weight_lbs")}
            inputMode="decimal"
            value={weightLbs}
            onChange={setWeightLbs}
            placeholder="165"
          />
        </>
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
    <div className="su-stack">
      <div className="su-opts">
        {ACTIVITY_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            onClick={() => setActivityLevel(level)}
            aria-pressed={activityLevel === level}
            className="su-opt su-opt--row"
          >
            <span>{activityLabel(level)}</span>
          </button>
        ))}
      </div>
      <div className="su-group" role="group" aria-labelledby={fid("training-label")}>
        <p id={fid("training-label")} className="su-label">
          {t("signup.wizard.training_days")}
        </p>
        <div className="su-opts su-opts--days">
          {TRAINING_DAY_OPTIONS.map((days) => (
            <button
              key={days}
              type="button"
              onClick={() => setTrainingDaysPerWeek(days)}
              aria-pressed={trainingDaysPerWeek === days}
              className="su-opt"
            >
              {days}
            </button>
          ))}
        </div>
      </div>
      <div className="su-group" role="group" aria-labelledby={fid("equipment-label")}>
        <p id={fid("equipment-label")} className="su-label">
          {t("onboarding.equipment")}
        </p>
        <div className="su-opts su-opts--three">
          {EQUIPMENT_ACCESS_OPTIONS.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setEquipmentAccess(value)}
              aria-pressed={equipmentAccess === value}
              className="su-opt"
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
  fid,
}: SignupStepProps) {
  return (
    <div className="su-stack">
      {/* How long, not a self-rated level: it sets Alex's volume and progression. */}
      <div className="su-group" role="group" aria-labelledby={fid("history-label")}>
        <p id={fid("history-label")} className="su-label">
          {t("onboarding.training_history")}
        </p>
        <div className="su-opts">
          {TRAINING_HISTORY.map((value) => (
            <button
              key={value}
              type="button"
              onClick={() => setTrainingHistory(value)}
              aria-pressed={trainingHistory === value}
              className="su-opt su-opt--row"
            >
              <span>{trainingHistoryLabel(value)}</span>
            </button>
          ))}
        </div>
      </div>
      <div className="su-group" role="group" aria-labelledby={fid("status-label")}>
        <p id={fid("status-label")} className="su-label">
          {t("signup.wizard.status.title")}
        </p>
        <div className="su-opts su-opts--two">
          <button
            type="button"
            onClick={() => setIsNatural(true)}
            aria-pressed={isNatural}
            className="su-opt"
          >
            {t("onboarding.natural")}
          </button>
          <button
            type="button"
            onClick={() => setIsNatural(false)}
            aria-pressed={!isNatural}
            className="su-opt"
          >
            {t("onboarding.enhanced")}
          </button>
        </div>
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
    <div className="su-stack">
      <div className="su-group" role="group" aria-labelledby={fid("diet-label")}>
        <p id={fid("diet-label")} className="su-label">
          {t("onboarding.diet")}
        </p>
        <div className="su-opts su-opts--two">
          {DIETARY_PREFERENCES.map((pref) => (
            <button
              key={pref}
              type="button"
              onClick={() => setDietaryPreference(pref)}
              aria-pressed={dietaryPreference === pref}
              className="su-opt"
            >
              {dietLabel(pref)}
            </button>
          ))}
        </div>
      </div>
      <NoteField
        id={fid("allergies")}
        label={t("signup.wizard.allergies")}
        value={allergies}
        onChange={setAllergies}
        rows={2}
        maxLength={500}
        placeholder={t("signup.wizard.allergies_placeholder")}
      />
      <NoteField
        id={fid("disliked")}
        label={t("signup.wizard.disliked_foods")}
        value={dislikedFoods}
        onChange={setDislikedFoods}
        rows={2}
        maxLength={500}
        placeholder={t("signup.wizard.disliked_foods_placeholder")}
      />
      <NoteField
        id={fid("health")}
        label={t("signup.wizard.health_conditions")}
        value={healthConditions}
        onChange={setHealthConditions}
        rows={2}
        maxLength={500}
        placeholder={t("signup.wizard.health_conditions_placeholder")}
      />
      <NoteField
        id={fid("bio")}
        label={t("onboarding.bio")}
        value={bio}
        onChange={setBio}
        rows={3}
        maxLength={1000}
        placeholder={t("onboarding.bio_placeholder")}
      />
      <div>
        <div className="f su-up">
          <input
            id={fid("referral")}
            type="text"
            autoCapitalize="characters"
            autoCorrect="off"
            spellCheck={false}
            maxLength={20}
            value={referralCodeInput}
            onChange={(e) => setReferralCodeInput(e.target.value.toUpperCase())}
            placeholder={t("signup.wizard.referral.placeholder")}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : fid("referral-hint")}
          />
          <label htmlFor={fid("referral")}>{t("signup.wizard.referral.title")}</label>
        </div>
        <p id={fid("referral-hint")} className="su-note">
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

const isEmail = (value: string) => otpSendSchema.safeParse({ email: value.trim() }).success;

export function SignupEmailStep({
  t,
  fid,
  email,
  setEmail,
  setError,
  error,
  errorId,
  legalAccepted,
  setLegalAccepted,
}: SignupStepProps) {
  const kai = useKai();
  const wasValid = useRef(false);
  const valid = isEmail(email);
  const lookAtText = (el: HTMLElement, length: number) => {
    const box = el.getBoundingClientRect();
    kai.lookAtPoint(box.left + 16 + Math.min(length * 8.5, box.width - 60), box.top + 30);
  };
  return (
    <div className="su-stack">
      <div className={`f${valid ? " valid" : ""}${error && !valid ? " err" : ""}`}>
        <input
          id={fid("email")}
          type="email"
          inputMode="email"
          value={email}
          onFocus={(e) => {
            kai.react("emailFocus");
            lookAtText(e.currentTarget, email.length);
            if (!email) kai.speak(t("login.kai.type_email"));
          }}
          onChange={(e) => {
            const next = e.target.value;
            setEmail(next);
            setError(null);
            kai.typed();
            lookAtText(e.currentTarget, next.length);
            const now = isEmail(next);
            if (now && !wasValid.current) kai.react("emailValid");
            wasValid.current = now;
          }}
          placeholder=" "
          autoComplete="email"
          {...fault(error, errorId)}
        />
        <label htmlFor={fid("email")}>{t("login.email_placeholder")}</label>
        <ValidIcon />
      </div>
      <LegalConsentCheckbox
        checked={legalAccepted}
        onChange={(on) => {
          setLegalAccepted(on);
          setError(null);
        }}
      />
    </div>
  );
}

/** Apple and Google prove the address themselves, so there is no code to type. */
export function SocialButtons({ continueWithProvider, busy, t }: SignupStepProps) {
  return (
    <>
      <p className="su-or">{t("signup.social.or")}</p>
      <div className="su-social">
        <button type="button" onClick={() => void continueWithProvider("apple")} disabled={busy}>
          <svg width="17" height="20" viewBox="0 0 17 20" fill="currentColor" aria-hidden>
            <path d="M14 10.6c0-2.1 1.7-3.1 1.8-3.2-1-1.4-2.500-1.600-3.100-1.700-1.300-.1-2.500.8-3.200.8-.7 0-1.700-.8-2.800-.7C5.300 5.800 4 6.600 3.200 7.800c-1.500 2.600-.4 6.500 1.100 8.600.7 1 1.600 2.200 2.700 2.200 1.100 0 1.500-.7 2.800-.7s1.700.7 2.800.7c1.200 0 1.900-1 2.600-2.100.8-1.200 1.200-2.400 1.200-2.400-.1 0-2.400-.9-2.400-3.500zM11.900 4.300c.6-.7 1-1.700.9-2.700-.9 0-1.900.6-2.500 1.300-.6.600-1.100 1.700-.9 2.600 1 .1 1.900-.5 2.500-1.200z" />
          </svg>
          {t("signup.social.apple")}
        </button>
        <button type="button" onClick={() => void continueWithProvider("google")} disabled={busy}>
          <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden>
            <path fill="#4285f4" d="M17.600 9.200c0-.6-.1-1.200-.2-1.700H9v3.300h4.800a4.100 4.100 0 0 1-1.800 2.700v2.200h2.900c1.700-1.600 2.700-3.900 2.700-6.500z" />
            <path fill="#34a853" d="M9 18c2.400 0 4.500-.8 6-2.200l-2.900-2.200c-.8.5-1.800.9-3.100.9-2.300 0-4.300-1.600-5-3.700H1v2.300A9 9 0 0 0 9 18z" />
            <path fill="#fbbc05" d="M4 10.700a5.400 5.400 0 0 1 0-3.400V5H1a9 9 0 0 0 0 8.100l3-2.400z" />
            <path fill="#ea4335" d="M9 3.600c1.300 0 2.500.5 3.400 1.300L15 2.300A9 9 0 0 0 1 5l3 2.300C4.700 5.200 6.700 3.600 9 3.600z" />
          </svg>
          {t("signup.social.google")}
        </button>
      </div>
    </>
  );
}
