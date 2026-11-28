/** Legal document versions — bump when policy text changes (triggers re-consent). */

export const TERMS_VERSION = "2.1.0";
export const PRIVACY_VERSION = "2026-08-22";
export const COOKIES_VERSION = "2026-08-21";
export const MEDICAL_DISCLAIMER_VERSION = "2026-08-21";

/**
 * Contracting name used in product copy and legal documents.
 */
export const LEGAL_ENTITY = "Kaify Ai";

export const LEGAL_URL = "https://kaifyai.org";
export const TERMS_PATH = "/terms";
export const PRIVACY_PATH = "/privacy";
export const COOKIES_PATH = "/cookies";
export const KVKK_PATH = "/kvkk";
export const MEDICAL_DISCLAIMER_PATH = "/disclaimer";
/** Public Play Console / store account-deletion request URL. */
export const DELETE_ACCOUNT_PATH = "/delete-account";
export const SUPPORT_EMAIL = "support@kaifyai.org";
/** Public privacy contact — same mailbox as support. */
export const PRIVACY_EMAIL = "support@kaifyai.org";
export const LEGAL_CONTACT_EMAIL = "support@kaifyai.org";

/** Published business address. */
export const LEGAL_OPERATIONAL_ADDRESS =
  "Toros Mah., Çukurova, Adana 01150, Türkiye";

/** Governing law and venue of the Terms. */
export const GOVERNING_LAW = "Republic of Türkiye";
export const VENUE = "Adana, Türkiye";

/** Termly embed data-id for /privacy (optional; in-repo policy is canonical). */
export const PRIVACY_TERMLY_DATA_ID =
  process.env.NEXT_PUBLIC_TERMLY_PRIVACY_DATA_ID?.trim() ?? "";

export const CONSENT_TYPES = {
  TERMS_PRIVACY: "terms_privacy",
  AI_HEALTH: "ai_health",
  PHOTO_ANALYSIS: "photo_analysis",
  PUSH_NOTIFICATIONS: "push_notifications",
} as const;

export type ConsentType = (typeof CONSENT_TYPES)[keyof typeof CONSENT_TYPES];

export const PENDING_LEGAL_CONSENT_KEY = "kaify_legal_pending";

export type PendingLegalConsent = {
  termsVersion: string;
  privacyVersion: string;
  acceptedAt: string;
};

export function consentPolicyVersion(type: ConsentType): string {
  switch (type) {
    case CONSENT_TYPES.TERMS_PRIVACY:
      return `${TERMS_VERSION}+${PRIVACY_VERSION}`;
    case CONSENT_TYPES.AI_HEALTH:
      return "ai_health_v2";
    case CONSENT_TYPES.PHOTO_ANALYSIS:
      return "photo_analysis_v2";
    case CONSENT_TYPES.PUSH_NOTIFICATIONS:
      return "push_notifications_v1";
    default:
      return "unknown";
  }
}

/** Payment provider (Merchant of Record): Creem, operated by Armitage Labs OÜ. */
export const PAYMENT_PROVIDER = "Creem";
export const PAYMENT_BUYER_TERMS_URL = "https://www.creem.io/buyer-terms";
export const PAYMENT_PRIVACY_URL = "https://www.creem.io/privacy";
/** Creem customer portal: orders, receipts, cancellation. */
export const PAYMENT_CUSTOMER_PORTAL_URL = "https://creem.io/my-orders/login";
export const REFUND_PATH = "/refund";
