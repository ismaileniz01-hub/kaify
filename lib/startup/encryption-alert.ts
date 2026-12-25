import { logger } from "@/lib/logger";
import { deliverAlert } from "@/lib/observability/alert-webhook";
import { isFieldEncryptionEnabled } from "@/lib/security/field-crypto";

/**
 * Without a valid DATA_ENCRYPTION_KEY production keeps working, but chat text
 * and health notes are stored readable. That must not pass as one line in a
 * log: it raises a critical alert at every start, the detailed health check
 * reports it down, and the Admin Hub shows it after unlocking.
 *
 * It does not stop the boot: the key can only be set by the owner, and a site
 * that is down protects nobody.
 */
export async function alertIfFieldEncryptionOff(): Promise<boolean> {
  if (process.env.NODE_ENV !== "production" || isFieldEncryptionEnabled()) return false;
  const message = process.env.DATA_ENCRYPTION_KEY?.trim()
    ? "DATA_ENCRYPTION_KEY is malformed (need 32 bytes, base64); health data is stored as plaintext"
    : "DATA_ENCRYPTION_KEY is not set; health data is stored as plaintext";
  logger.error("field encryption is off in production", { message });
  await deliverAlert({ alertType: "field_encryption_off", severity: "critical", message });
  return true;
}
