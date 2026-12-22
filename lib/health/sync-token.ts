import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Background step-sync credential. The phone keeps the token in the Keychain
 * (iOS) or app-private storage (Android); the server keeps only its SHA-256.
 * It can upload step counts for one user and nothing else, and is revoked on
 * disconnect, on a new connect from the same platform, or when the health
 * consent is withdrawn.
 */
export const HEALTH_SYNC_TOKEN_PREFIX = "khs_";
const TOKEN_PATTERN = /^khs_[A-Za-z0-9_-]{43}$/;

export function createHealthSyncToken(): string {
  return `${HEALTH_SYNC_TOKEN_PREFIX}${randomBytes(32).toString("base64url")}`;
}

export function isWellFormedHealthSyncToken(token: string): boolean {
  return TOKEN_PATTERN.test(token);
}

export function hashHealthSyncToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

export function healthSyncHashesEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
}

/** `Authorization: Bearer khs_…` → token, or null for anything else. */
export function readHealthSyncBearer(header: string | null): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  if (!match) return null;
  const token = match[1]!;
  return isWellFormedHealthSyncToken(token) ? token : null;
}
