"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { SignupVerifyStep } from "@/components/auth/SignupVerifyStep";
import { BmiFlash } from "@/components/auth/BmiFlash";
import { computeBmi } from "@/lib/health/bmi";
import { recordHealthConsent } from "@/lib/legal/record-health-consent";
import { ArrowIcon, BackIcon, OutIcon } from "@/components/kai-stage/icons";
import { useKai } from "@/components/kai-stage/KaiStage";
import { calmCard, shakeCard } from "@/components/kai-stage/shake";
import { useLateCaptcha } from "@/components/kai-stage/use-late-captcha";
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
  SocialButtons,
  type SignupStepProps,
  type UnitSystem,
} from "./signup-wizard-steps";
import "./signup.css";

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
  /** Where to go after the profile: usually the checkout of the plan picked before. */
  redirectTo?: string;
  /** Told when the longer profile steps start, so the stage can make room. */
  onProfileSteps?: (on: boolean) => void;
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

export function SignupWizard({ redirectTo = "/pricing", onProfileSteps }: Props) {
  const { lang, t } = useLang();
  const kai = useKai();
  const rootRef = useRef<HTMLDivElement>(null);
  const captchaOn = useLateCaptcha(rootRef);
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
    calmCard(rootRef.current);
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

  const inProfile = currentStep !== "email" && currentStep !== "verify";
  useEffect(() => {
    onProfileSteps?.(inProfile);
  }, [inProfile, onProfileSteps]);

  /** Say what is wrong on the card and through Kai. */
  const fail = useCallback(
    (message: string) => {
      setError(message);
      shakeCard(rootRef.current);
      kai.react("emailInvalid");
    },
    [kai],
  );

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
      void redirectToWebCheckoutAfterSignup(redirectTo);
    }
  }, [
    alreadyAuthedNeedsProfile,
    isAuthenticated,
    isLoading,
    profile,
    redirectTo,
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
      kai.react("success");
      await refreshSession();
      if (flowKind === "paid" || hasPaidPlan(profile)) {
        window.location.assign("/welcome");
        return;
      }
      await redirectToWebCheckoutAfterSignup(redirectTo);
    },
    [flowKind, isAuthenticated, kai, profile, redirectTo, refreshSession],
  );

  const rememberReferral = useCallback((): boolean => {
    const raw = referralCodeInput.trim();
    if (!raw) {
      setPendingReferral(null);
      return true;
    }
    const parsed = referralCodeSchema.safeParse(raw);
    if (!parsed.success) {
      fail(t("signup.wizard.referral.invalid"));
      return false;
    }
    setPendingReferral(parsed.data);
    return true;
  }, [fail, referralCodeInput, t]);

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
    kai.react("checking");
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
        fail(apiErrorMessage(result.code, t));
        return false;
      }
      kai.react("codeSent");
      return true;
    } finally {
      setBusy(false);
    }
  }, [captchaRef, email, fail, kai, lang, t]);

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
        const wanted = hasPaidPlan(me) ? null : redirectTo;
        window.location.assign(resolvePostAuthRedirect(me, wanted, { native }));
        return;
      }
      kai.react("secretBlur");
      kai.react("emailValid");
      setDirection("forward");
      setStepIndex(FIRST_PROFILE_STEP);
    } catch {
      fail(t("onboarding.error"));
    } finally {
      setBusy(false);
    }
  }, [fail, kai, redirectTo, refreshSession, t]);

  const continueWithProvider = useCallback(
    async (provider: SocialProvider) => {
      if (!legalAccepted) {
        fail(t("signup.social.need_terms"));
        return;
      }
      void hapticSelection();
      setBusy(true);
      setError(null);
      try {
        storePendingLegalConsent();
        const nextEmail = await requestProviderEmail(provider);
        if (!otpSendSchema.safeParse({ email: nextEmail }).success) {
          fail(t("signup.social.failed"));
          return;
        }
        setEmail(nextEmail);
        // Apple or Google already proved the address: no code step.
        await afterSignIn();
      } catch (error) {
        if (error instanceof SocialEmailError && error.code === "cancelled") return;
        if (error instanceof SocialEmailError && error.code === "unavailable") {
          fail(t("signup.social.unavailable"));
          return;
        }
        fail(t("signup.social.failed"));
      } finally {
        setBusy(false);
      }
    },
    [afterSignIn, fail, legalAccepted, t],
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
        fail(t("onboarding.error"));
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
    fail,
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

  const signInHref =
    redirectTo === "/pricing" ? "/login" : `/login?next=${encodeURIComponent(redirectTo)}`;

  const stepProps: SignupStepProps = {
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

  /** The button never sits there dead without a reason on the first step. */
  const submit = () => {
    if (busy) return;
    if (currentStep === "email" && !canContinue) {
      const typed = otpSendSchema.safeParse({ email: email.trim() }).success;
      fail(typed ? t("signup.social.need_terms") : t("errors.VALIDATION_ERROR"));
      return;
    }
    if (canContinue) void goNext();
  };

  const skipNotes = () => {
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
      fail(t("onboarding.error"));
      setBusy(false);
    });
  };

  const canGoBack = stepIndex > 0 && !(isAuthenticated && stepIndex <= flow.indexOf("about"));
  const progress = t("signup.wizard.progress", {
    current: String(stepIndex + 1),
    total: String(progressTotal),
  });

  return (
    <div ref={rootRef}>
      <div
        className="su-progress"
        role="progressbar"
        aria-valuemin={1}
        aria-valuemax={progressTotal}
        aria-valuenow={stepIndex + 1}
        aria-label={progress}
        style={{ "--p": `${((stepIndex + 1) / progressTotal) * 100}%` } as CSSProperties}
      >
        <span />
      </div>
      <div className="su-top">
        {canGoBack && (
          <button type="button" className="backbtn" onClick={goBack}>
            <BackIcon />
            {t("signup.wizard.back")}
          </button>
        )}
        <span className="su-count" aria-hidden>
          {progress}
        </span>
      </div>

      <div
        key={`${currentStep}-${stepIndex}`}
        className={`su-panel${direction === "back" ? " su-panel--back" : ""}`}
      >
        <div className="title">
          <h2 ref={stepTitleRef} tabIndex={-1}>
            {stepTitle}
          </h2>
          <p>{stepSubtitle}</p>
        </div>

        {currentStep === "verify" ? (
          <SignupVerifyStep
            email={email.trim().toLowerCase()}
            onVerified={afterSignIn}
            onChangeEmail={changeEmail}
          />
        ) : bmiFlash !== null ? (
          <BmiFlash bmi={bmiFlash} onDone={finishBmiFlash} />
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              submit();
            }}
          >
            {currentStep === "email" && <SignupEmailStep {...stepProps} />}
            {currentStep === "about" && <SignupAboutStep {...stepProps} />}
            {currentStep === "body" && <SignupBodyStep {...stepProps} />}
            {currentStep === "goal" && (
              <div className="su-stack su-opts">
                {PRIMARY_GOALS.map((goal) => (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => setPrimaryGoal(goal)}
                    aria-pressed={primaryGoal === goal}
                    className="su-opt su-opt--row"
                  >
                    <span>
                      {goalLabel(goal)}
                      <small>
                        {t(`signup.wizard.goal.desc.${goal}` as "signup.wizard.goal.desc.build_muscle")}
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            )}
            {currentStep === "activity" && <SignupActivityStep {...stepProps} />}
            {currentStep === "background" && <SignupBackgroundStep {...stepProps} />}
            {currentStep === "nutrition" && <SignupNutritionStep {...stepProps} />}

            <p id={errorId} role="alert" className={error ? "su-error" : "sr"}>
              {error}
            </p>

            <button
              type="submit"
              className="cta"
              disabled={busy || (currentStep !== "email" && !canContinue)}
              data-keyboard-cta
            >
              {busy && <span className="spin" aria-hidden />}
              {busy
                ? currentStep === "email"
                  ? t("login.otp.loading")
                  : t("onboarding.submitting")
                : currentStep === "nutrition"
                  ? t("signup.profile.submit")
                  : t("signup.wizard.continue")}
              {!busy && <ArrowIcon />}
            </button>

            {currentStep === "nutrition" && (
              <div className="alt">
                <button
                  type="button"
                  className="link"
                  onClick={skipNotes}
                  disabled={busy || !healthConsent || !aiConsent}
                >
                  {t("signup.wizard.skip_lifestyle")}
                </button>
              </div>
            )}

            {currentStep === "email" && (
              <>
                <SocialButtons {...stepProps} />
                <InvisibleRecaptcha captchaRef={captchaRef} defer={!captchaOn} />
              </>
            )}
          </form>
        )}
      </div>

      {stepIndex === 0 && !alreadyAuthedNeedsProfile && (
        <div className="join">
          <span>{t("signup.already_account")}</span>
          <Link href={signInHref}>
            {t("login.mode.signin")} <OutIcon />
          </Link>
        </div>
      )}
    </div>
  );
}
