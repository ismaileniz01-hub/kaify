/**
 * Model-side detection of "I did it" messages, in any language.
 *
 * The regexes in workout-log.ts and chat-log.ts only know a few Turkish and
 * English phrasings, so "bacak günü yaptım" or a German "Training erledigt"
 * never got a card. The coach model reads the whole conversation in the
 * user's language; when the user reports a finished workout or water they
 * drank, it ends its reply with a short hidden marker. The server reads the
 * marker, strips it, and opens the usual confirmation card. The regexes stay
 * as a fallback when no marker comes.
 *
 * Format (always at the very end of the reply):
 *   ⟦log:workout kcal=320⟧   kcal optional, this session's estimate
 *   ⟦log:water l=0.5⟧        liters the user said they drank
 *   ⟦log:meal⟧                the user said they ate something just now
 *   ⟦log:yes⟧ / ⟦log:no⟧      the user answered your offer to add it to analytics
 */

export type CoachLogSignal =
  | { kind: "workout"; caloriesBurned?: number; workouts: number; explicitCount?: boolean }
  | { kind: "water"; liters: number }
  | { kind: "meal" }
  | { kind: "answer"; yes: boolean };

const MARKER_OPEN = "⟦";
const MARKER_RE = /⟦\s*log:(workout|water|meal|yes|no)([^⟧]{0,80})⟧/giu;

function paramNumber(params: string, name: string): number | undefined {
  const match = params.match(new RegExp(`(?:^|\\s)${name}\\s*=\\s*(\\d+(?:[.,]\\d+)?)`, "i"));
  if (!match?.[1]) return undefined;
  const n = Number(match[1].replace(",", "."));
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

/** First marker in the text, or null. Values are clamped to sane ranges. */
export function parseCoachLogMarker(text: string): CoachLogSignal | null {
  if (!text || !text.includes(MARKER_OPEN)) return null;
  MARKER_RE.lastIndex = 0;
  const match = MARKER_RE.exec(text);
  MARKER_RE.lastIndex = 0;
  if (!match?.[1]) return null;
  const kind = match[1].toLowerCase();
  const params = match[2] ?? "";
  if (kind === "workout") {
    const kcal = paramNumber(params, "kcal");
    const count = paramNumber(params, "n");
    return {
      kind: "workout",
      workouts: count != null ? Math.min(5, Math.max(1, Math.round(count))) : 1,
      ...(count != null ? { explicitCount: true } : {}),
      ...(kcal != null && kcal >= 50 && kcal <= 3000
        ? { caloriesBurned: Math.round(kcal) }
        : {}),
    };
  }
  if (kind === "water") {
    const liters = paramNumber(params, "l");
    if (liters == null || liters > 5) return null;
    return { kind: "water", liters: Math.round(liters * 100) / 100 };
  }
  if (kind === "yes" || kind === "no") return { kind: "answer", yes: kind === "yes" };
  return { kind: "meal" };
}

/** Remove every complete marker (and the space before it). */
export function stripCoachLogMarkers(text: string): string {
  if (!text || !text.includes(MARKER_OPEN)) return text;
  return text.replace(/\s*⟦\s*log:[^⟧]{0,90}⟧/giu, "").trimEnd();
}

/**
 * For streaming: hide complete markers and anything from an unclosed "⟦"
 * onward, so the user never sees a half-written marker.
 */
export function hideCoachLogMarkers(text: string): string {
  const stripped = stripCoachLogMarkers(text);
  const open = stripped.lastIndexOf(MARKER_OPEN);
  return open >= 0 ? stripped.slice(0, open).trimEnd() : stripped;
}

/** Prompt line for the coach capsule (static, so it stays in the prompt cache). */
export const ALEX_LOG_MARKER_RULE =
  "log_marker: if in THIS message the user says they finished a workout today (any language or wording, e.g. 'bacak günü yaptım', 'done with training', 'Training erledigt'), end your reply with ⟦log:workout kcal=N⟧ where N is your estimate for this session (omit kcal= if you cannot estimate). Never for plans, questions, tomorrow, or a past day. If the user is answering your earlier offer to add a workout to analytics, end with ⟦log:yes⟧ or ⟦log:no⟧ instead. The marker is hidden from the user; never mention it.";

export const MAYA_LOG_MARKER_RULE =
  "log_marker: if in THIS message the user says they drank water just now (any language), end your reply with ⟦log:water l=LITERS⟧ (one glass = 0.25); if they say they ate something just now, end with ⟦log:meal⟧. Never for plans, questions or other drinks. If the user is answering your earlier offer to add something to analytics, end with ⟦log:yes⟧ or ⟦log:no⟧ instead. The marker is hidden from the user; never mention it.";
