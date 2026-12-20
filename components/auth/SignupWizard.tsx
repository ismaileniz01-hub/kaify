"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { SignupVerifyStep } from "@/components/auth/SignupVerifyStep";
import { BmiFlash } from "@/components/auth/BmiFlash";
import { computeBmi } from "@/lib/health/bmi";
import { recordHealthConsent } from "@/lib/legal/record-health-consent";
import { ScrollReveal } from "@/components/landing/ScrollReveal";
import { FloatingOrbs } from "@/components/landing/FloatingOrbs";
import { FitnessWallpaper } from "@/components/FitnessWallpaper";
import { isOtpResendCooldown, sendEmailLoginCode } from "@/lib/auth/email-otp";
import { requestProviderEmail, SocialEmailError, type SocialProvider } from "@/lib/auth/social-email";
import { apiErrorMessage } from "@/lib/i18n/api-error";
import {
  executeInvisibleRecaptcha,
  InvisibleRecaptcha,
  useInvisibleRecaptchaRef,
} from "@/components/security/InvisibleRecaptcha";
import { hasPaidPlan, resolvePostAuthRedirect } from "@/lib/auth/post-auth-redirect";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { isNativePlatform } from "@/lib/native/platform";
import { hapticSelection } from "@/lib/native/haptics";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";
import { useKeyboardOffset } from "@/hooks/useKeyboardOffset";
import { redirectToWebCheckoutAfterSignup } from "@/lib/billing/native-web-checkout";
import {
  PENDING_LEGAL_CONSENT_KEY,
  PRIVACY_VERSION,
  TERMS_VERSION,
} from "@/lib/legal/constants";
import { apiPost } from "@/lib/api/client";
import { postClientProductEvent } from "@/lib/events/client-beacon";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { meetsMinimumAge } from "@/lib/compliance/age";
import {
  type ActivityLevel,
  type DietaryPreference,
  type EquipmentAccess,
  type Gender,
  type OnboardingInput,
  type TrainingHistory,
} from "@/lib/validations/onboarding.schema";
import { experienceFromHistory } from "@/lib/coaching/training-prescription";
import {
  PRIMARY_GOALS,
  type PrimaryGoal,
} from "@/lib/validations/goals.schema";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";
import {
  clearPendingReferral,
  getPendingReferral,
  setPendingReferral,
  REFERRAL_APPLIED_EVENT,
} from "@/lib/referral";
import { referralCodeSchema } from "@/lib/validations/referral.schema";
import type { ProfileDTO } from "@/lib/types/domain.types";
import {
  SignupAboutStep,
  SignupActivityStep,
  SignupBackgroundStep,
  SignupBodyStep,
  SignupEmailStep,
  SignupNutritionStep,
  type SignupStepProps,
  type UnitSystem,
} from "./signup-wizard-steps";

type WizardStepId =
  | "email"
  | "about"
  | "body"
  | "goal"
  | "activity"
  | "background"
  | "nutrition"
  | "verify";

/**
 * Sign in first, then the profile. A typed email is proven with a code right
 * away; Apple or Google prove it themselves, so they skip the code step.
 * Payment is the screen after this list.
 */
const FULL_FLOW: WizardStepId[] = [
  "email",
  "verify",
  "about",
  "body",
  "goal",
  "activity",
  "background",
  "nutrition",
];
const FIRST_PROFILE_STEP = FULL_FLOW.indexOf("about");

/** Already has an account. Paid members stop here; unpaid members continue to checkout. */
const PROFILE_FLOW: WizardStepId[] = [
  "about",
  "body",
  "goal",
  "activity",
  "background",
  "nutrition",
];

const CM_PER_IN = 2.54;
const KG_PER_LB = 0.453592;

function inchesToCm(feet: number, inches: number): number {
  return Math.round((feet * 12 + inches) * CM_PER_IN);
}

function lbsToKg(lbs: number): number {
  return Math.round(lbs * KG_PER_LB * 10) / 10;
}

type Props = {
  redirectTo?: string;
};

function storePendingLegalConsent(): void {
  localStorage.setItem(
    PENDING_LEGAL_CONSENT_KEY,
    JSON.stringify({
      termsVersion: TERMS_VERSION,
      privacyVersion: PRIVACY_VERSION,
      acceptedAt: new Date().toISOString(),
    }),
  );
}

export function SignupWizard({ redirectTo = "/pricing" }: Props) {
  void redirectTo;
  const { lang, t } = useLang();
  useScrollFocusedInputIntoView();
  useKeyboardOffset();
  const { isAuthenticated, isLoading, profile, refreshSession } = useSession();
  const idPrefix = useId();
  const errorId = `${idPrefix}-error`;
  const fid = (name: string) => `${idPrefix}-${name}`;

  const alreadyAuthedNeedsProfile =
    isAuthenticated && !isLoading && profile?.onboardingStatus === "PAID";

  const [flowKind, setFlowKind] = useState<"pending" | "signup" | "returning" | "paid">(
    "pending",
  );
  useEffect(() => {
    if (flowKind !== "signup") return;
    let stored = "";
    try {
      stored = sessionStorage.getItem("kaify_social_email") ?? "";
      sessionStorage.removeItem("kaify_social_email");
    } catch {
      return;
    }
    const emailValue = stored.trim().toLowerCase();
    if (!otpSendSchema.safeParse({ email: emailValue }).success) return;
    setEmail(emailValue);
    setLegalAccepted(true);
    setStepIndex(FIRST_PROFILE_STEP);
  }, [flowKind]);

  useEffect(() => {
    if (isLoading || flowKind !== "pending") return;
    if (alreadyAuthedNeedsProfile && hasPaidPlan(profile)) {
      setFlowKind("paid");
      return;
    }
    if (alreadyAuthedNeedsProfile) {
      setFlowKind("returning");
      return;
    }
    setFlowKind("signup");
  }, [alreadyAuthedNeedsProfile, flowKind, isLoading, profile]);

  useEffect(() => {
    if (flowKind === "pending") return;
    if (flowKind === "signup") {
      postClientProductEvent({
        name: "signup.started",
        properties: { flow: "email", method: "otp" },
      });
      postClientProductEvent({
        name: "onboarding.started",
        properties: { flow: "signup", version: "v3" },
      });
      return;
    }
    postClientProductEvent({
      name: "onboarding.started",
      properties: { flow: "lifestyle", version: "v3" },
    });
  }, [flowKind]);

  const flow = flowKind === "signup" || flowKind === "pending" ? FULL_FLOW : PROFILE_FLOW;
  const includesPayment = flowKind !== "paid";
  const progressTotal = flow.length + (includesPayment ? 1 : 0);

  const [stepIndex, setStepIndex] = useState(0);
  // K-079: move focus to the new step's heading so screen readers announce it
  // and keyboard users start at the top of the step (not on the first render).
  const stepTitleRef = useRef<HTMLHeadingElement>(null);
  const firstStepRenderRef = useRef(true);
  useEffect(() => {
    if (firstStepRenderRef.current) {
      firstStepRenderRef.current = false;
      return;
    }
    stepTitleRef.current?.focus({ preventScroll: false });
  }, [stepIndex]);
  const [direction, setDirection] = useState<"forward" | "back">("forward");

  useEffect(() => {
    if (flowKind === "pending") return;
    const step = flow[stepIndex];
    if (!step) return;
    postClientProductEvent({
      name: "onboarding.step_viewed",
      properties: { flow: flowKind === "signup" ? "signup" : "lifestyle", step },
    });
  }, [flow, flowKind, stepIndex]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  /** BMI shown for a moment after the body step, before the next step opens. */
  const [bmiFlash, setBmiFlash] = useState<number | null>(null);

  const [email, setEmail] = useState("");
  const [legalAccepted, setLegalAccepted] = useState(false);
  const [displayName, setDisplayName] = useState("");
  // Gender, goal and training age start unanswered: coaches treat these as
  // trusted answers, so a preset the user just clicked past would be wrong.
  const [gender, setGender] = useState<Gender | null>(null);
  const [birthDate, setBirthDate] = useState("");
  const [unitSystem, setUnitSystem] = useState<UnitSystem>("metric");
  const [heightCm, setHeightCm] = useState("");
  const [weightKg, setWeightKg] = useState("");
  const [heightFt, setHeightFt] = useState("");
  const [heightIn, setHeightIn] = useState("");
  const [weightLbs, setWeightLbs] = useState("");
  const [primaryGoal, setPrimaryGoal] = useState<PrimaryGoal | null>(null);
  const [activityLevel, setActivityLevel] =
    useState<ActivityLevel>("moderately_active");
  const [trainingDaysPerWeek, setTrainingDaysPerWeek] = useState(3);
  const [equipmentAccess, setEquipmentAccess] = useState<EquipmentAccess>("gym");
  const [trainingHistory, setTrainingHistory] = useState<TrainingHistory | null>(null);
  const [isNatural, setIsNatural] = useState(true);
  const [dietaryPreference, setDietaryPreference] =
    useState<DietaryPreference>("omnivore");
  const [allergies, setAllergies] = useState("");
  const [dislikedFoods, setDislikedFoods] = useState("");
  const [healthConditions, setHealthConditions] = useState("");
  const [countryCode, setCountryCode] = useState(lang === "tr" ? "TR" : "");
  const [bio, setBio] = useState("");
  const [referralCodeInput, setReferralCodeInput] = useState("");
  const [healthConsent, setHealthConsent] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const captchaRef = useInvisibleRecaptchaRef();

  useEffect(() => {
    const pending = getPendingReferral();
    if (pending) setReferralCodeInput(pending);
  }, []);

  const currentStep = flow[stepIndex] ?? "email";
  const progressPct = Math.round(((stepIndex + 1) / progressTotal) * 100);

  const heightNum = useMemo(() => {
    if (unitSystem === "metric") {
      return Number.parseInt(heightCm, 10);
    }
    const ft = Number.parseInt(heightFt, 10) || 0;
    const inches = Number.parseInt(heightIn, 10) || 0;
    if (ft <= 0 && inches <= 0) return Number.NaN;
    return inchesToCm(ft, inches);
  }, [heightCm, heightFt, heightIn, unitSystem]);

  const weightNum = useMemo(() => {
    if (unitSystem === "metric") {
      return Number.parseFloat(weightKg);
    }
    const lbs = Number.parseFloat(weightLbs);
    if (!Number.isFinite(lbs)) return Number.NaN;
    return lbsToKg(lbs);
  }, [unitSystem, weightKg, weightLbs]);

  useEffect(() => {
    if (isLoading) return;
    if (alreadyAuthedNeedsProfile && profile?.displayName) {
      setDisplayName(profile.displayName);
    }
    if (isAuthenticated && profile && profile.onboardingStatus !== "PAID") {
      if (hasPaidPlan(profile)) {
        return;
      }
      void redirectToWebCheckoutAfterSignup();
    }
  }, [
    alreadyAuthedNeedsProfile,
    isAuthenticated,
    isLoading,
    profile,
  ]);

  const buildPayload = useCallback((): OnboardingInput => {
    return {
      displayName: displayName.trim(),
      gender: gender ?? "prefer_not_to_say",
      birthDate,
      heightCm: heightNum,
      weightKg: weightNum,
      experienceLevel: trainingHistory ? experienceFromHistory(trainingHistory) : "beginner",
      trainingHistory: trainingHistory ?? undefined,
      isNatural,
      bio: bio.trim(),
      locale: lang,
      primaryGoal: primaryGoal ?? "stay_fit",
      activityLevel,
      trainingDaysPerWeek,
      equipmentAccess,
      dietaryPreference,
      allergies: allergies.trim(),
      dislikedFoods: dislikedFoods.trim(),
      healthConditions: healthConditions.trim(),
      countryCode,
    };
  }, [
    activityLevel,
    allergies,
    bio,
    birthDate,
    countryCode,
    dietaryPreference,
    dislikedFoods,
    displayName,
    equipmentAccess,
    trainingHistory,
    gender,
    healthConditions,
    heightNum,
    isNatural,
    lang,
    primaryGoal,
    trainingDaysPerWeek,
    weightNum,
  ]);

  const finishProfile = useCallback(
    async (data: OnboardingInput) => {
      if (isAuthenticated) {
        const code = getPendingReferral();
        if (code) {
          try {
            await apiPost("/api/referral", { code });
            window.dispatchEvent(new Event(REFERRAL_APPLIED_EVENT));
          } catch {
            // Invalid codes must not block checkout.
          }
          clearPendingReferral();
        }
      }
      // K-065: consent is stored before any health data is.
      await recordHealthConsent("signup_wizard");
      await apiPost<ProfileDTO>("/api/onboarding", data);
      await refreshSession();
      if (flowKind === "paid" || hasPaidPlan(profile)) {
        window.location.assign("/welcome");
        return;
      }
      await redirectToWebCheckoutAfterSignup();
    },
    [flowKind, isAuthenticated, profile, refreshSession],
  );

  const rememberReferral = useCallback((): boolean => {
    const raw = referralCodeInput.trim();
    if (!raw) {
      setPendingReferral(null);
      return true;
    }
    const parsed = referralCodeSchema.safeParse(raw);
    if (!parsed.success) {
      setError(t("signup.wizard.referral.invalid"));
      return false;
    }
    setPendingReferral(parsed.data);
    return true;
  }, [referralCodeInput, t]);

  const canContinue = useMemo(() => {
    switch (currentStep) {
      case "about":
        return (
          displayName.trim().length >= 1 &&
          birthDate.length > 0 &&
          meetsMinimumAge(birthDate) &&
          /^[A-Za-z]{2}$/.test(countryCode) &&
          gender !== null
        );
      case "goal":
        return primaryGoal !== null;
      case "background":
        return trainingHistory !== null;
      case "nutrition": {
        if (!healthConsent || !aiConsent) return false;
        const raw = referralCodeInput.trim();
        if (!raw) return true;
        return referralCodeSchema.safeParse(raw).success;
      }
      case "email":
        return otpSendSchema.safeParse({ email: email.trim() }).success && legalAccepted;
      case "verify":
        return true;
      case "body":
        return (
          Number.isFinite(heightNum) &&
          heightNum >= 50 &&
          heightNum <= 280 &&
          Number.isFinite(weightNum) &&
          weightNum >= 20 &&
          weightNum <= 500
        );
      case "activity":
        return trainingDaysPerWeek >= 0 && trainingDaysPerWeek <= 7;
      default:
        return false;
    }
  }, [
    aiConsent,
    birthDate,
    countryCode,
    currentStep,
    displayName,
    email,
    gender,
    healthConsent,
    heightNum,
    legalAccepted,
    primaryGoal,
    referralCodeInput,
    trainingDaysPerWeek,
    trainingHistory,
    weightNum,
  ]);

  const goBack = useCallback(() => {
    if (stepIndex <= 0) return;
    void hapticSelection();
    setDirection("back");
    setError(null);
    setStepIndex((i) => i - 1);
  }, [stepIndex]);

  const sendAccountCode = useCallback(async () => {
    const trimmedEmail = email.trim().toLowerCase();
    setBusy(true);
    try {
      storePendingLegalConsent();
      const recaptchaToken = await executeInvisibleRecaptcha(captchaRef);
      const result = await sendEmailLoginCode(
        trimmedEmail,
        recaptchaToken,
        lang === "tr" ? "tr" : "en",
      );
      // A cooldown means a code was sent moments ago: continue to the code step.
      if (!result.ok && !isOtpResendCooldown(result)) {
        setError(apiErrorMessage(result.code, t));
        return false;
      }
      return true;
    } finally {
      setBusy(false);
    }
  }, [captchaRef, email, lang, t]);

  /**
   * The address is proven (code or Apple/Google) and the session is live.
   * A new account continues with the profile; an existing one was a sign-in.
   */
  const afterSignIn = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      await refreshSession();
      const me = await fetchWebCheckoutProfile();
      if (me && me.onboardingStatus !== "PAID") {
        const native = await isNativePlatform();
        window.location.assign(resolvePostAuthRedirect(me, null, { native }));
        return;
      }
      setDirection("forward");
      setStepIndex(FIRST_PROFILE_STEP);
    } catch {
      setError(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  }, [refreshSession, t]);

  const continueWithProvider = useCallback(
    async (provider: SocialProvider) => {
      if (!legalAccepted) {
        setError(t("signup.social.need_terms"));
        return;
      }
      void hapticSelection();
      setBusy(true);
      setError(null);
      try {
        storePendingLegalConsent();
        const nextEmail = await requestProviderEmail(provider);
        if (!otpSendSchema.safeParse({ email: nextEmail }).success) {
          setError(t("signup.social.failed"));
          return;
        }
        setEmail(nextEmail);
        // Apple or Google already proved the address: no code step.
        await afterSignIn();
      } catch (error) {
        if (error instanceof SocialEmailError && error.code === "cancelled") return;
        if (error instanceof SocialEmailError && error.code === "unavailable") {
          setError(t("signup.social.unavailable"));
          return;
        }
        setError(t("signup.social.failed"));
      } finally {
        setBusy(false);
      }
    },
    [afterSignIn, legalAccepted, t],
  );

  const goNext = useCallback(async () => {
    void hapticSelection();
    setError(null);

    if (currentStep === "about" && birthDate && !meetsMinimumAge(birthDate)) {
      setError(t("signup.wizard.birth.underage"));
      return;
    }

    if (currentStep === "body") {
      const bmi = computeBmi(heightNum, weightNum);
      if (Number.isFinite(bmi)) {
        setBmiFlash(bmi);
        return;
      }
    }

    if (currentStep === "email") {
      const sent = await sendAccountCode();
      if (!sent) return;
    }

    if (currentStep === "nutrition") {
      if (!rememberReferral()) return;
      setBusy(true);
      try {
        await finishProfile(buildPayload());
      } catch {
        setError(t("onboarding.error"));
        setBusy(false);
      }
      return;
    }

    if (stepIndex < flow.length - 1) {
      setDirection("forward");
      setStepIndex((i) => i + 1);
    }
  }, [
    birthDate,
    buildPayload,
    currentStep,
    finishProfile,
    flow.length,
    heightNum,
    rememberReferral,
    sendAccountCode,
    stepIndex,
    t,
    weightNum,
  ]);

  const finishBmiFlash = useCallback(() => {
    setBmiFlash(null);
    setDirection("forward");
    setStepIndex((i) => Math.min(i + 1, flow.length - 1));
  }, [flow.length]);

  const changeEmail = useCallback(() => {
    setError(null);
    setDirection("back");
    setStepIndex(Math.max(0, flow.indexOf("email")));
  }, [flow]);

  const genderLabel = (g: Gender) => t(`onboarding.gender.${g}` as "onboarding.gender.male");
  const trainingHistoryLabel = (value: TrainingHistory) =>
    t(`onboarding.training_history.${value}` as "onboarding.training_history.none");
  const goalLabel = (goal: PrimaryGoal) =>
    t(`goals.primary.${goal}` as "goals.primary.build_muscle");
  const activityLabel = (level: ActivityLevel) =>
    t(`onboarding.activity.${level}` as "onboarding.activity.sedentary");
  const dietLabel = (pref: DietaryPreference) =>
    t(`onboarding.diet.${pref}` as "onboarding.diet.omnivore");
  const equipmentLabel = (value: EquipmentAccess) =>
    t(`onboarding.equipment.${value}` as "onboarding.equipment.home");

  const stepTitle = t(`signup.wizard.${currentStep}.title` as "signup.wizard.email.title");
  const stepSubtitle =
    currentStep === "email"
      ? t("signup.wizard.email.subtitle_first")
      : currentStep === "verify"
        ? t("login.otp.subtitle")
        : t(`signup.wizard.${currentStep}.subtitle` as "signup.wizard.body.subtitle");

  const stepProps: SignupStepProps = {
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
    setUnitSystem,
    unitSystem,
    heightCm,
    setHeightCm,
    weightKg,
    setWeightKg,
    heightFt,
    setHeightFt,
    heightIn,
    setHeightIn,
    weightLbs,
    setWeightLbs,
    setActivityLevel,
    activityLevel,
    activityLabel,
    setTrainingDaysPerWeek,
    trainingDaysPerWeek,
    setEquipmentAccess,
    equipmentAccess,
    equipmentLabel,
    setTrainingHistory,
    trainingHistory,
    trainingHistoryLabel,
    setIsNatural,
    isNatural,
    setDietaryPreference,
    dietaryPreference,
    dietLabel,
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
    healthConsent,
    aiConsent,
    setHealthConsent,
    setAiConsent,
    continueWithProvider,
    busy,
    email,
    setEmail,
    legalAccepted,
    setLegalAccepted,
  };

  return (
    <section className="signup-hero relative overflow-hidden pb-20 pt-28 sm:pt-32">
      <div className="absolute inset-0">
        <FitnessWallpaper softVignette />
      </div>
      <FloatingOrbs />
      <div className="landing-hero-glow" aria-hidden />

      <div className="landing-container relative z-10">
        <ScrollReveal>
          <div className="mx-auto max-w-xl text-center">
            <p className="mb-3 text-sm font-semibold uppercase tracking-[0.28em] text-purple-300/80">
              {t("signup.page.eyebrow")}
            </p>
            <h1 className="text-3xl font-bold text-white sm:text-4xl">
              {t("signup.page.title")}
            </h1>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={100} className="mx-auto mt-8 max-w-md">
          <div
            className="signup-wizard-progress-sticky"
            role="progressbar"
            aria-valuemin={1}
            aria-valuemax={progressTotal}
            aria-valuenow={stepIndex + 1}
            aria-label={t("signup.wizard.progress", {
              current: String(stepIndex + 1),
              total: String(progressTotal),
            })}
          >
            <div className="signup-wizard-progress" aria-hidden>
              <div
                className="signup-wizard-progress__fill"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-2 text-center text-xs text-zinc-500">
              {t("signup.wizard.progress", {
                current: String(stepIndex + 1),
                total: String(progressTotal),
              })}
            </p>
          </div>
        </ScrollReveal>

        <ScrollReveal delay={160} className="mt-8">
          <div className="signup-wizard-card mx-auto max-w-md">
            {stepIndex > 0 && !(isAuthenticated && stepIndex <= flow.indexOf("about")) && (
              <button
                type="button"
                onClick={goBack}
                className="signup-wizard-back mb-4 flex min-h-11 items-center gap-1.5 text-xs font-medium text-zinc-400 transition hover:text-white"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                {t("signup.wizard.back")}
              </button>
            )}

            <div className="signup-wizard-header">
                <p className="signup-wizard-step-label">
                  {t("signup.wizard.step_label", {
                    current: String(stepIndex + 1),
                    total: String(progressTotal),
                  })}
                </p>
                <h2 ref={stepTitleRef} tabIndex={-1} className="signup-wizard-title outline-none">{stepTitle}</h2>
                <p className="signup-wizard-subtitle">{stepSubtitle}</p>
              </div>

            <div className="signup-wizard-track">
              <div
                key={`${currentStep}-${stepIndex}`}
                className={`signup-wizard-panel ${
                  direction === "back" ? "signup-wizard-panel--back" : ""
                }`}
              >
                {currentStep === "about" && (
                  <SignupAboutStep {...stepProps} />
                )}

                {currentStep === "body" && bmiFlash !== null && (
                  <BmiFlash bmi={bmiFlash} onDone={finishBmiFlash} />
                )}

                {currentStep === "body" && bmiFlash === null && (
                  <SignupBodyStep {...stepProps} />
                )}

                {currentStep === "goal" && (
                  <div className="flex flex-col gap-2">
                    {PRIMARY_GOALS.map((goal) => (
                      <button
                        key={goal}
                        type="button"
                        onClick={() => setPrimaryGoal(goal)}
                        aria-pressed={primaryGoal === goal}
                        className={`signup-wizard-option signup-wizard-option--row ${
                          primaryGoal === goal ? "signup-wizard-option--active" : ""
                        }`}
                      >
                        <span className="flex flex-col items-start gap-0.5 text-left">
                          <span>{goalLabel(goal)}</span>
                          <span className="text-xs font-normal opacity-70">
                            {t(`signup.wizard.goal.desc.${goal}` as "signup.wizard.goal.desc.build_muscle")}
                          </span>
                        </span>
                      </button>
                    ))}
                  </div>
                )}

                {currentStep === "activity" && (
                  <SignupActivityStep {...stepProps} />
                )}

                {currentStep === "background" && (
                  <SignupBackgroundStep {...stepProps} />
                )}

                {currentStep === "nutrition" && (
                  <SignupNutritionStep {...stepProps} />
                )}

                {currentStep === "email" && (
                  <SignupEmailStep {...stepProps} />
                )}

                {currentStep === "verify" && (
                  <SignupVerifyStep
                    email={email.trim().toLowerCase()}
                    onVerified={afterSignIn}
                    onChangeEmail={changeEmail}
                  />
                )}
              </div>
            </div>

            {error && (
              <p
                id={errorId}
                role="alert"
                className="mt-4 rounded-xl border border-red-500/25 bg-red-500/10 px-3 py-2 text-center text-xs text-red-200"
              >
                {error}
              </p>
            )}

            {currentStep !== "verify" && bmiFlash === null && (
              <div className="mt-6 flex flex-col gap-3">
                <button
                  type="button"
                  onClick={() => void goNext()}
                  disabled={!canContinue || busy}
                  className="landing-btn landing-btn--primary flex w-full items-center justify-center gap-2 disabled:opacity-40"
                  data-keyboard-cta
                >
                  {busy
                    ? t("login.otp.loading")
                    : currentStep === "nutrition"
                      ? t("signup.profile.submit")
                      : t("signup.wizard.continue")}
                  <ArrowRight className="h-4 w-4 rtl:rotate-180" />
                </button>

                {currentStep === "nutrition" && (
                  <button
                    type="button"
                    onClick={() => {
                      setAllergies("");
                      setDislikedFoods("");
                      setHealthConditions("");
                      setBio("");
                      setError(null);
                      setBusy(true);
                      void finishProfile({
                        ...buildPayload(),
                        allergies: "",
                        dislikedFoods: "",
                        healthConditions: "",
                        bio: "",
                      }).catch(() => {
                        setError(t("onboarding.error"));
                        setBusy(false);
                      });
                    }}
                    disabled={busy || !healthConsent || !aiConsent}
                    className="min-h-11 text-center text-sm text-zinc-500 transition hover:text-zinc-300 disabled:opacity-40"
                  >
                    {t("signup.wizard.skip_lifestyle")}
                  </button>
                )}
              </div>
            )}

            {stepIndex === 0 && !alreadyAuthedNeedsProfile && (
              <p className="signup-card__footer mt-4 !border-t-0 !px-0 !pb-0">
                {t("signup.already_account")}{" "}
                <Link href="/login?mode=signin" className="signup-card__link">
                  {t("login.mode.signin")}
                </Link>
              </p>
            )}
          </div>
        </ScrollReveal>
        <InvisibleRecaptcha captchaRef={captchaRef} />
      </div>
    </section>
  );
}
