import { CONSENT_TYPES, consentPolicyVersion } from "@/lib/legal/constants";

/** Fired when the server refuses a request because a consent is missing. */
export const CONSENT_REQUIRED_EVENT = "kaify:consent-required";
export const CONSENT_REQUIRED_REASON = "consent_required";

const LATER_KEY = "kaify_ai_consent_later";

/** "Not now" (or a withdrawal) is remembered, so the question does not nag. */
export function rememberAiConsentLater(): void {
  try {
    localStorage.setItem(LATER_KEY, consentPolicyVersion(CONSENT_TYPES.AI_HEALTH));
  } catch {
    // Private mode: the question is simply asked again next time.
  }
}

export function aiConsentPostponed(): boolean {
  try {
    return localStorage.getItem(LATER_KEY) === consentPolicyVersion(CONSENT_TYPES.AI_HEALTH);
  } catch {
    return false;
  }
}

type ErrorLike = { code: string; details?: unknown };

/**
 * Background traffic (reads, the step upload) must not open the dialog; only
 * something the person just did may ask again.
 */
export function announceMissingConsent(path: string, method: string, error: ErrorLike): void {
  if (typeof window === "undefined" || error.code !== "FORBIDDEN") return;
  const details = error.details as { reason?: string; consentType?: string } | undefined;
  if (details?.reason !== CONSENT_REQUIRED_REASON) return;
  if (method === "GET" || method === "HEAD" || path.includes("/health/")) return;
  window.dispatchEvent(
    new CustomEvent(CONSENT_REQUIRED_EVENT, { detail: { consentType: details.consentType } }),
  );
}
