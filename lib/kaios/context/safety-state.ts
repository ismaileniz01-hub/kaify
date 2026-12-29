import { sanitizeUserText } from "@/lib/ai/prompt-safety";

/**
 * Canonical safety state extraction — must survive casual tier pruning.
 */

/**
 * Allergies, intolerances, injuries, health limits, medication, pregnancy and
 * dietary restrictions. These lines are never dropped: tier-0 turns and
 * over-budget prompts keep them. `health_limitations` (onboarding health
 * conditions) and the "(told in chat)" safety-fact labels used to fall
 * through to general state because `\b` does not split "health_limitations".
 */
const SAFETY_LINE_RE =
  /(?:^|[^a-z])(allerg\w*|injur\w*|limitations?|contraindicat\w*|health.?constraint\w*|health_limitations|dietary.?restrict\w*|intoleran\w*|medications?|pregnan\w*|sakatl[iı]k\w*|alerji\w*)\b/i;

/** Product facts coaches must keep even on casual greetings (tier 0). */
const STICKY_LINE_RE =
  /\b(primary_goal|experience_level|training_days_per_week|activity_level|dietary_preference|disliked_foods|user_gender|familiarity_stage|user_age_band|height_cm|weight_kg|preferred_units|calorie_goal|protein_goal_g|carbs_goal_g|fat_goal_g|calories_today|protein_today_g|water_today_l|leo_lagging|leo_overall|leo_priority|leo_scores|alex_last_plan|alex_last_workout|training_focus|equipment_access|training_age|training_plan|goal_plan|nutrition_focus|lifter_status|user_country)\b/i;

export function splitSafetyAndGeneralState(userState?: string): {
  safetyState?: string;
  stickyState?: string;
  generalState?: string;
} {
  if (!userState?.trim()) return {};
  const parts = userState
    .split(/;\s*|\n+/)
    .map((p) => p.trim())
    .filter(Boolean);
  const safety: string[] = [];
  const sticky: string[] = [];
  const general: string[] = [];
  for (const part of parts) {
    if (SAFETY_LINE_RE.test(part)) safety.push(part);
    else if (STICKY_LINE_RE.test(part)) sticky.push(part);
    else general.push(part);
  }
  return {
    safetyState: safety.length ? safety.join("; ") : undefined,
    stickyState: sticky.length ? sticky.join("; ") : undefined,
    generalState: general.length ? general.join("; ") : undefined,
  };
}

export function hasCanonicalSafetyState(userState?: string): boolean {
  return Boolean(splitSafetyAndGeneralState(userState).safetyState);
}

/**
 * Keep safety + onboarding/teammate facts when USER_CONTEXT is over budget.
 * Truncate general fitness prose last so leo_lagging / calorie_goal survive.
 */
export function prioritizeTrustedUserState(
  userState: string,
  maxChars: number,
): string {
  const trimmed = userState.trim();
  if (!trimmed) return "";
  if (trimmed.length <= maxChars) return trimmed;
  const { safetyState, stickyState, generalState } =
    splitSafetyAndGeneralState(trimmed);
  const essential = [safetyState, stickyState].filter(Boolean).join("; ");
  if (!essential) return `${trimmed.slice(0, Math.max(0, maxChars - 1))}…`;
  if (essential.length >= maxChars) {
    // Safety lines are never cut, even past the budget: an allergy that
    // falls off the end of the prompt is the same as no allergy.
    if (safetyState && safetyState.length >= maxChars - 1) return safetyState;
    if (!safetyState) return `${essential.slice(0, Math.max(0, maxChars - 1))}…`;
    const room = maxChars - safetyState.length - 2;
    return room > 1 && stickyState
      ? `${safetyState}; ${stickyState.slice(0, room - 1)}…`
      : safetyState;
  }
  if (!generalState) return essential;
  const room = maxChars - essential.length - 2;
  if (room <= 1) return essential;
  const general =
    generalState.length <= room
      ? generalState
      : `${generalState.slice(0, room - 1)}…`;
  return `${essential}; ${general}`;
}

/**
 * USER_CONTEXT text for a prompt: prioritized, sanitized and capped at
 * `maxChars`, except that safety lines are never cut (the cap grows to fit
 * them). Every prompt builder that sends USER_CONTEXT uses this.
 */
export function sanitizeTrustedUserState(userState: string, maxChars: number): string {
  const prioritized = prioritizeTrustedUserState(userState, maxChars);
  return sanitizeUserText(prioritized, Math.max(maxChars, prioritized.length));
}
