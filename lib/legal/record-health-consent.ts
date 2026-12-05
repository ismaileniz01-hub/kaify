import { apiPost } from "@/lib/api/client";
import { CONSENT_TYPES } from "@/lib/legal/constants";

/**
 * K-065: health data (weight, height, health conditions, steps, workouts,
 * meals) may only be stored after explicit health + AI consent (GDPR Art. 9,
 * KVKK m.6). The server refuses those writes without it, so forms that collect
 * health data record the consent first.
 */
export async function recordHealthConsent(source: string): Promise<void> {
  await apiPost("/api/consent", {
    consentType: CONSENT_TYPES.AI_HEALTH,
    metadata: { healthData: true, aiProcessing: true, source },
  });
}
