/**
 * What the sign-up answers mean for training and eating, as fixed rules.
 *
 * Coaches used to receive only raw labels ("experience_level: beginner",
 * "primary_goal: build_muscle") and were left to guess what to do with them,
 * so two users with opposite answers got much the same plan. This turns the
 * answers into concrete targets every coach sees in USER_CONTEXT: training
 * volume, effort, progression, split and deload, and the goal's nutrition
 * focus and weekly weight-change target.
 *
 * Ranges follow the usual evidence-based guidance for natural lifters
 * (weekly hard sets per muscle ~10-20, more with training age; 1.6-2.2 g/kg
 * protein; lean gain ~0.25-0.5 %/week for novices, less with training age;
 * fat loss ~0.5-1 %/week).
 */

export const TRAINING_HISTORY = [
  "none",
  "under_1y",
  "1_3y",
  "3_5y",
  "over_5y",
] as const;
export type TrainingHistory = (typeof TRAINING_HISTORY)[number];

export type ExperienceLevelValue = "beginner" | "intermediate" | "advanced";

/** The coarse level kept in profiles.experience_level, derived from training age. */
export function experienceFromHistory(history: TrainingHistory): ExperienceLevelValue {
  switch (history) {
    case "none":
    case "under_1y":
      return "beginner";
    case "1_3y":
    case "3_5y":
      return "intermediate";
    case "over_5y":
      return "advanced";
  }
}

export function isTrainingHistory(value: unknown): value is TrainingHistory {
  return typeof value === "string" && (TRAINING_HISTORY as readonly string[]).includes(value);
}

/** Five tiers: a complete newcomer needs different rules from a one-year beginner. */
export type TrainingTier = "new" | "beginner" | "intermediate" | "upper_intermediate" | "advanced";

export function trainingTier(
  history: string | null | undefined,
  experienceLevel: string | null | undefined,
): TrainingTier | null {
  if (isTrainingHistory(history)) {
    return (
      {
        none: "new",
        under_1y: "beginner",
        "1_3y": "intermediate",
        "3_5y": "upper_intermediate",
        over_5y: "advanced",
      } as const
    )[history];
  }
  if (experienceLevel === "beginner") return "beginner";
  if (experienceLevel === "intermediate") return "intermediate";
  if (experienceLevel === "advanced") return "advanced";
  return null;
}

type TierRules = {
  setsPerMuscleWeek: [number, number];
  rir: string;
  progression: string;
  deload: string;
  technique: string;
};

const TIER_RULES: Record<TrainingTier, TierRules> = {
  new: {
    setsPerMuscleWeek: [6, 10],
    rir: "RIR 3-4 (stop well before failure)",
    progression:
      "first 2 weeks learn the movements with light loads, then add reps each session and +2.5 kg (upper) / +5 kg (lower) once the top of the rep range is reached",
    deload: "no planned deload, take an easy week only if sore or tired for days",
    technique: "teach form cues for every lift, machines and simple compounds first, no max-effort tests",
  },
  beginner: {
    setsPerMuscleWeek: [8, 12],
    rir: "RIR 2-3",
    progression: "linear: add load session to session while reps hold, when stuck twice, reset 10 % and rebuild",
    deload: "deload every 8-10 weeks or after two stalled sessions in a row",
    technique: "keep form checks frequent, mostly compound lifts",
  },
  intermediate: {
    setsPerMuscleWeek: [10, 16],
    rir: "RIR 1-2 on the last sets",
    progression: "double progression: work up the rep range, then add load, aim for weekly rather than per-session gains",
    deload: "deload every 6-8 weeks",
    technique: "compounds plus targeted isolation for lagging muscles",
  },
  upper_intermediate: {
    setsPerMuscleWeek: [12, 18],
    rir: "RIR 0-2 (last set of isolation work may go to failure)",
    progression: "weekly undulating loads (heavy / moderate / light days) with double progression, track e1RM trends",
    deload: "deload every 5-7 weeks",
    technique: "rotate exercise variations each block, specialise one or two muscles at a time",
  },
  advanced: {
    setsPerMuscleWeek: [14, 20],
    rir: "RIR 0-2, planned failure on isolation work only",
    progression: "periodised blocks (accumulation then intensification), progress is measured per 4-8 week block, not per session",
    deload: "deload every 4-6 weeks",
    technique: "specialisation phases, varied rep ranges and exercise rotation, small gains are normal",
  },
};

function splitFor(days: number, tier: TrainingTier): string {
  if (days <= 0) return "no set gym days yet, suggest 2 full-body sessions to start";
  if (days <= 2) return `${days}x full body`;
  if (days === 3) {
    return tier === "new" || tier === "beginner" ? "3x full body" : "full body x3 or upper/lower/full";
  }
  if (days === 4) return "upper/lower x2";
  if (days === 5) return tier === "new" || tier === "beginner" ? "upper/lower + full body" : "upper/lower + push/pull/legs";
  return "push/pull/legs x2";
}

type GoalRules = {
  training: string;
  reps: string;
  cardio: string;
  nutrition: string;
  /** Weekly body-weight change target, % of body weight. */
  weeklyChange: (tier: TrainingTier) => string;
  volumeShift: number;
};

const GOAL_RULES: Record<string, GoalRules> = {
  build_muscle: {
    training: "muscle gain, hypertrophy focus, volume at the top of the range, progressive overload every week",
    reps: "mostly 6-12 reps, some 12-20 on isolation",
    cardio: "2x 20-30 min easy cardio for health, never let it cut into lifting",
    nutrition:
      "small calorie surplus, protein spread over 3-5 meals, carbs around training, if weight rises faster than the target, trim ~150 kcal",
    weeklyChange: (tier) =>
      tier === "new" || tier === "beginner"
        ? "+0.25 to +0.5 % body weight per week"
        : tier === "intermediate"
          ? "+0.15 to +0.3 % per week"
          : "+0.1 to +0.2 % per week",
    volumeShift: 2,
  },
  lose_weight: {
    training:
      "fat loss first, keep lifting heavy to hold muscle (volume can sit at the low end of the range), never switch to light 'toning' work",
    reps: "mostly 5-10 reps on compounds, 8-15 on isolation",
    cardio: "8-10k steps a day plus 2-3 cardio sessions, cardio supports the deficit, food creates it",
    nutrition:
      "calorie deficit with high protein, fibre and volume foods for fullness, weigh in daily, judge the 7-day average, if losing faster than 1 % a week, add ~150 kcal",
    weeklyChange: () => "-0.5 to -1 % body weight per week",
    volumeShift: -2,
  },
  recomposition: {
    training:
      "recomposition, strength and muscle first, progressive overload is the main signal that it works",
    reps: "mostly 6-12 reps",
    cardio: "8k+ steps a day, 1-2 easy cardio sessions",
    nutrition:
      "small deficit with the highest protein target, judge by waist, photos and strength, not the scale",
    weeklyChange: () => "weight roughly stable (0 to -0.25 % per week) while waist shrinks",
    volumeShift: 0,
  },
  stay_fit: {
    training: "general fitness, full-body strength plus conditioning, enjoyable and sustainable",
    reps: "8-15 reps",
    cardio: "150+ min a week of moderate cardio",
    nutrition: "eat at maintenance, balanced plates, protein at every meal",
    weeklyChange: () => "weight stable",
    volumeShift: -2,
  },
  endurance: {
    training:
      "endurance, most sessions are endurance work, 2 strength sessions a week support it (lower volume, heavy compounds)",
    reps: "strength work 4-8 reps, low volume",
    cardio: "progress weekly endurance volume by about 10 %",
    nutrition: "carbs scale with training load, fuel long sessions, protein for recovery",
    weeklyChange: () => "weight stable",
    volumeShift: -4,
  },
};

export type PrescriptionInput = {
  primaryGoal?: string | null;
  trainingHistory?: string | null;
  experienceLevel?: string | null;
  trainingDaysPerWeek?: number | null;
  equipmentAccess?: string | null;
  isNatural?: boolean | null;
  under18?: boolean;
};

/**
 * Lines for USER_CONTEXT. Empty when neither goal nor level is known, so a
 * profile without answers never gets invented targets.
 */
export function coachPlanLines(input: PrescriptionInput): string[] {
  const tier = trainingTier(input.trainingHistory, input.experienceLevel);
  const goal = input.primaryGoal && GOAL_RULES[input.primaryGoal] ? input.primaryGoal : null;
  if (!tier && !goal) return [];
  const lines: string[] = [];
  const days =
    typeof input.trainingDaysPerWeek === "number" && Number.isFinite(input.trainingDaysPerWeek)
      ? Math.max(0, Math.min(7, Math.trunc(input.trainingDaysPerWeek)))
      : null;

  if (isTrainingHistory(input.trainingHistory)) {
    lines.push(`training_age: ${input.trainingHistory}`);
  }

  if (tier) {
    const rules = TIER_RULES[tier];
    const shift = goal ? GOAL_RULES[goal].volumeShift : 0;
    const low = Math.max(4, rules.setsPerMuscleWeek[0] + shift);
    const high = Math.max(low + 2, rules.setsPerMuscleWeek[1] + shift);
    const plan = [
      `level ${tier}`,
      `${low}-${high} hard sets per muscle per week`,
      input.under18 ? "RIR 2+ always, no 1RM tests (under 18)" : rules.rir,
      rules.progression,
      rules.deload,
      rules.technique,
    ];
    if (days !== null) plan.push(`split ${splitFor(days, tier)}`);
    if (input.equipmentAccess === "home" || input.equipmentAccess === "limited") {
      plan.push("home or limited equipment, dumbbell, band and bodyweight progressions (harder variations, tempo, more reps) instead of barbell loads");
    }
    lines.push(`training_plan (Alex follows this, do not re-ask the user's level): ${plan.join(" | ")}`);
  }

  if (goal) {
    const rules = GOAL_RULES[goal];
    const goalTier = tier ?? "beginner";
    lines.push(
      `goal_plan: ${rules.training} | reps ${rules.reps} | cardio ${rules.cardio} | weekly weight target ${rules.weeklyChange(goalTier)}`,
    );
    lines.push(`nutrition_focus (Maya follows this): ${rules.nutrition}`);
  }

  if (input.isNatural === true && tier && tier !== "new") {
    lines.push(
      "lifter_status: natural, set realistic muscle-gain expectations for their training age and never suggest performance-enhancing drugs",
    );
  } else if (input.isNatural === false) {
    lines.push(
      "lifter_status: reports using performance enhancers, never give dosing or sourcing advice, encourage medical supervision and regular blood work",
    );
  }
  return lines;
}
