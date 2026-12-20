/**
 * Application-level field encryption (AES-256-GCM).
 *
 * Supabase already encrypts the database disk at rest. This layer also keeps
 * chat text and free-text health notes unreadable in a leaked backup, a leaked
 * service-role key or a mis-scoped SQL read: only the app server, which holds
 * DATA_ENCRYPTION_KEY, can read them.
 *
 * Stored format (one text value):
 *   kfe1:<keyId>:<iv, 12 bytes base64url>:<tag, 16 bytes base64url>:<ciphertext base64url>
 * The field name (e.g. "chat_messages.content") is bound as GCM additional data,
 * so a value copied into another column does not decrypt.
 *
 * Rollout is safe in any order:
 * - With no key configured, writes stay plaintext and reads pass plaintext through.
 * - With a key, new writes are encrypted; old plaintext rows still read fine
 *   until the backfill (field-encryption-backfill.service.ts) encrypts them.
 *
 * Keys (Railway variables):
 *   DATA_ENCRYPTION_KEY            "<keyId>:<base64 of 32 random bytes>" (keyId optional, default "k1")
 *   DATA_ENCRYPTION_KEYS_PREVIOUS  comma-separated old "<keyId>:<base64>" entries, decrypt-only (rotation)
 * Losing the key makes encrypted data unreadable. Keep a copy outside Railway.
 *
 * Server only: imports node:crypto, so a client import fails the build.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { logger } from "@/lib/logger";

export type EncryptedField =
  | "chat_messages.content"
  | "coaching_memory.summary"
  | "coaching_memory.key_facts"
  | "user_coaching_state.injury_notes"
  | "profiles.health_conditions"
  | "profiles.allergies"
  | "user_safety_facts.value"
  | "coach_memories.text";

export const FIELD_CIPHER_PREFIX = "kfe1:";

const ALGORITHM = "aes-256-gcm";
const IV_BYTES = 12;
const KEY_BYTES = 32;
const DEFAULT_KEY_ID = "k1";
const KEY_ID_PATTERN = /^[A-Za-z0-9_-]{1,16}$/;
const CIPHER_PATTERN =
  /^kfe1:([A-Za-z0-9_-]{1,16}):([A-Za-z0-9_-]{16}):([A-Za-z0-9_-]{22}):([A-Za-z0-9_-]*)$/;

type KeyRing = {
  current: { id: string; key: Buffer } | null;
  byId: Map<string, Buffer>;
};

let cachedRing: { raw: string; ring: KeyRing } | null = null;
let warnedMissingKey = false;

function parseKeyEntry(entry: string): { id: string; key: Buffer } | null {
  const trimmed = entry.trim();
  if (!trimmed) return null;
  const sep = trimmed.indexOf(":");
  const id = sep > 0 ? trimmed.slice(0, sep) : DEFAULT_KEY_ID;
  const material = sep > 0 ? trimmed.slice(sep + 1) : trimmed;
  if (!KEY_ID_PATTERN.test(id)) return null;
  const key = Buffer.from(material, "base64");
  if (key.length !== KEY_BYTES) return null;
  return { id, key };
}

function loadKeyRing(): KeyRing {
  const currentRaw = process.env.DATA_ENCRYPTION_KEY?.trim() ?? "";
  const previousRaw = process.env.DATA_ENCRYPTION_KEYS_PREVIOUS?.trim() ?? "";
  const raw = `${currentRaw}|${previousRaw}`;
  if (cachedRing?.raw === raw) return cachedRing.ring;

  const byId = new Map<string, Buffer>();
  let current: KeyRing["current"] = null;

  if (currentRaw) {
    current = parseKeyEntry(currentRaw);
    if (!current) {
      logger.error("[field-crypto] DATA_ENCRYPTION_KEY is malformed (need 32 bytes, base64)");
    } else {
      byId.set(current.id, current.key);
    }
  }
  for (const entry of previousRaw.split(",")) {
    if (!entry.trim()) continue;
    const parsed = parseKeyEntry(entry);
    if (!parsed) {
      logger.error("[field-crypto] DATA_ENCRYPTION_KEYS_PREVIOUS has a malformed entry");
      continue;
    }
    if (!byId.has(parsed.id)) byId.set(parsed.id, parsed.key);
  }

  const ring = { current, byId };
  cachedRing = { raw, ring };
  return ring;
}

/** True when new writes are encrypted (a valid DATA_ENCRYPTION_KEY is set). */
export function isFieldEncryptionEnabled(): boolean {
  return loadKeyRing().current !== null;
}

/** True when the stored value is in the kfe1 cipher format. */
export function isEncryptedValue(value: unknown): value is string {
  return typeof value === "string" && CIPHER_PATTERN.test(value);
}

export function encryptField(value: string, field: EncryptedField): string;
export function encryptField(value: string | null, field: EncryptedField): string | null;
export function encryptField(
  value: string | null | undefined,
  field: EncryptedField,
): string | null | undefined;
export function encryptField(
  value: string | null | undefined,
  field: EncryptedField,
): string | null | undefined {
  if (value === null || value === undefined || value === "") return value;
  if (isEncryptedValue(value)) return value;

  const { current } = loadKeyRing();
  if (!current) {
    if (!warnedMissingKey && process.env.NODE_ENV === "production") {
      warnedMissingKey = true;
      logger.warn("[field-crypto] DATA_ENCRYPTION_KEY not set; sensitive fields stored as plaintext");
    }
    return value;
  }

  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGORITHM, current.key, iv);
  cipher.setAAD(Buffer.from(field, "utf8"));
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [
    "kfe1",
    current.id,
    iv.toString("base64url"),
    tag.toString("base64url"),
    ciphertext.toString("base64url"),
  ].join(":");
}

/**
 * Plaintext passes through unchanged (rows written before encryption).
 * A cipher value that cannot be read (unknown key, tampered) returns null and
 * logs, so ciphertext never reaches a user or a model prompt.
 */
export function decryptField(value: string, field: EncryptedField): string | null;
export function decryptField(value: string | null, field: EncryptedField): string | null;
export function decryptField(
  value: string | null | undefined,
  field: EncryptedField,
): string | null | undefined;
export function decryptField(
  value: string | null | undefined,
  field: EncryptedField,
): string | null | undefined {
  if (typeof value !== "string" || !value.startsWith(FIELD_CIPHER_PREFIX)) return value;
  const match = CIPHER_PATTERN.exec(value);
  if (!match) return value;

  const [, keyId, ivPart, tagPart, dataPart] = match;
  const key = loadKeyRing().byId.get(keyId);
  if (!key) {
    logger.error("[field-crypto] no key for stored value", { field, keyId });
    return null;
  }
  try {
    const decipher = createDecipheriv(ALGORITHM, key, Buffer.from(ivPart, "base64url"));
    decipher.setAAD(Buffer.from(field, "utf8"));
    decipher.setAuthTag(Buffer.from(tagPart, "base64url"));
    return Buffer.concat([
      decipher.update(Buffer.from(dataPart, "base64url")),
      decipher.final(),
    ]).toString("utf8");
  } catch {
    logger.error("[field-crypto] could not decrypt stored value", { field, keyId });
    return null;
  }
}

/** Prompt text for a safety value that is stored but cannot be decrypted. */
export const UNREADABLE_SAFETY_VALUE =
  "saved but unreadable right now; ask the user before suggesting any food, recipe or exercise";

/**
 * Like decryptField for safety values (allergies, health conditions, safety
 * facts). A stored value that cannot be decrypted (lost or wrong key) must not
 * read as "no allergy": it becomes UNREADABLE_SAFETY_VALUE so the coach asks.
 */
export function decryptSafetyField(
  value: string | null | undefined,
  field: EncryptedField,
): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  const plain = decryptField(value, field);
  if (plain === null || plain === undefined) return UNREADABLE_SAFETY_VALUE;
  return plain;
}

/** Decrypts `content` on a chat_messages row (any selected column set). */
export function decryptMessageRow<T extends { content?: string | null }>(row: T): T {
  if (!isEncryptedValue(row.content)) return row;
  return { ...row, content: decryptField(row.content, "chat_messages.content") };
}

export function decryptMessageRows<T extends { content?: string | null }>(
  rows: readonly T[] | null | undefined,
): T[] {
  return (rows ?? []).map(decryptMessageRow);
}

export function encryptMessageContent(value: string | null): string | null {
  return encryptField(value, "chat_messages.content");
}

/**
 * coaching_memory.key_facts: keys stay readable (they drive the keyed-fact
 * lookup and the `key_facts <> '{}'` filter); string values are encrypted.
 */
export function encryptKeyFacts<T>(facts: T): T {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) return facts;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(facts as Record<string, unknown>)) {
    out[k] = typeof v === "string" ? encryptField(v, "coaching_memory.key_facts") : v;
  }
  return out as T;
}

export function decryptKeyFacts<T>(facts: T): T {
  if (!facts || typeof facts !== "object" || Array.isArray(facts)) return facts;
  let changed = false;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(facts as Record<string, unknown>)) {
    if (isEncryptedValue(v)) {
      changed = true;
      out[k] = decryptField(v, "coaching_memory.key_facts");
    } else {
      out[k] = v;
    }
  }
  return (changed ? out : facts) as T;
}

/** Decrypts summary and key_facts on a coaching_memory row. */
export function decryptMemoryRow<T extends { summary?: string | null; key_facts?: unknown }>(
  row: T,
): T {
  const next: { summary?: string | null; key_facts?: unknown } = { ...row };
  if ("summary" in row) next.summary = decryptField(row.summary, "coaching_memory.summary");
  if ("key_facts" in row) next.key_facts = decryptKeyFacts(row.key_facts);
  return next as T;
}

/** Columns per table that hold kfe1 values (exports, backfill). */
export const ENCRYPTED_COLUMNS: Readonly<Record<string, readonly EncryptedField[]>> = {
  chat_messages: ["chat_messages.content"],
  coaching_memory: ["coaching_memory.summary", "coaching_memory.key_facts"],
  user_coaching_state: ["user_coaching_state.injury_notes"],
  profiles: ["profiles.health_conditions", "profiles.allergies"],
  user_safety_facts: ["user_safety_facts.value"],
  coach_memories: ["coach_memories.text"],
};

/** Decrypts every known encrypted column on an exported row of `table`. */
export function decryptExportRow(table: string, row: Record<string, unknown>): Record<string, unknown> {
  const fields = ENCRYPTED_COLUMNS[table];
  if (!fields) return row;
  const next = { ...row };
  for (const field of fields) {
    const column = field.slice(field.indexOf(".") + 1);
    if (!(column in next)) continue;
    next[column] =
      field === "coaching_memory.key_facts"
        ? decryptKeyFacts(next[column])
        : decryptField(next[column] as string | null, field);
  }
  return next;
}

/** Test hook: forget the parsed key ring (env changed). */
export function resetFieldCryptoCacheForTests(): void {
  cachedRing = null;
  warnedMissingKey = false;
}
