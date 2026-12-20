/**
 * One-time (idempotent) encryption of rows written before DATA_ENCRYPTION_KEY
 * was set. Runs inside the daily cleanup cron until nothing plaintext is left;
 * a no-op while no key is configured.
 *
 * Each row is updated only if its value is still the plaintext that was read
 * (`.eq(column, original)`), so a concurrent edit is never overwritten.
 */

import type { AdminSupabaseClient } from "@/lib/supabase/admin";
import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import { logger } from "@/lib/logger";
import {
  encryptField,
  encryptKeyFacts,
  FIELD_CIPHER_PREFIX,
  isFieldEncryptionEnabled,
} from "@/lib/security/field-crypto";

const PAGE_SIZE = 200;
const ENCRYPTED_LIKE = `${FIELD_CIPHER_PREFIX}%`;

type PageResult<Row> = { data: Row[] | null; error: { message: string } | null };
type WriteResult = { error: { message: string } | null };
type Outcome = { encrypted: number; done: boolean; errors: number };

/** Reads plaintext pages and encrypts row by row until done or out of time. */
async function drain<Row>(
  label: string,
  deadline: number,
  fetchPage: () => PromiseLike<PageResult<Row>>,
  encryptRow: (row: Row) => PromiseLike<WriteResult>,
): Promise<Outcome> {
  let encrypted = 0;
  let errors = 0;
  while (Date.now() < deadline) {
    const { data, error } = await fetchPage();
    if (error) {
      logger.warn("[field-encryption-backfill] select failed", {
        table: label,
        error: error.message,
      });
      return { encrypted, done: false, errors: errors + 1 };
    }
    const rows = data ?? [];
    if (rows.length === 0) return { encrypted, done: true, errors };

    let progressed = 0;
    for (const row of rows) {
      if (Date.now() >= deadline) return { encrypted, done: false, errors };
      const { error: updateError } = await encryptRow(row);
      if (updateError) {
        errors += 1;
        logger.warn("[field-encryption-backfill] update failed", {
          table: label,
          error: updateError.message,
        });
        continue;
      }
      encrypted += 1;
      progressed += 1;
    }
    // Every row in the page failed: stop instead of re-reading the same page.
    if (progressed === 0) return { encrypted, done: false, errors };
  }
  return { encrypted, done: false, errors };
}

export type FieldEncryptionBackfillResult = {
  enabled: boolean;
  encrypted: Record<string, number>;
  complete: boolean;
  errors: number;
};

export async function runFieldEncryptionBackfill(
  admin: AdminSupabaseClient,
  budgetMs = 15_000,
): Promise<FieldEncryptionBackfillResult> {
  if (!isFieldEncryptionEnabled()) {
    return { enabled: false, encrypted: {}, complete: false, errors: 0 };
  }
  const deadline = Date.now() + budgetMs;
  const outcomes: Record<string, Outcome> = {};

  outcomes["chat_messages.content"] = await drain(
    "chat_messages",
    deadline,
    () =>
      admin
        .from("chat_messages")
        .select("id, content")
        .not("content", "like", ENCRYPTED_LIKE)
        .neq("content", "")
        .limit(PAGE_SIZE),
    (row) =>
      admin
        .from("chat_messages")
        .update({ content: encryptField(row.content, "chat_messages.content") })
        .eq("id", row.id)
        .eq("content", row.content ?? ""),
  );

  outcomes["user_coaching_state.injury_notes"] = await drain(
    "user_coaching_state",
    deadline,
    () =>
      admin
        .from("user_coaching_state")
        .select("user_id, injury_notes")
        .not("injury_notes", "like", ENCRYPTED_LIKE)
        .neq("injury_notes", "")
        .limit(PAGE_SIZE),
    (row) =>
      admin
        .from("user_coaching_state")
        .update({
          injury_notes: encryptField(row.injury_notes, "user_coaching_state.injury_notes"),
        })
        .eq("user_id", row.user_id)
        .eq("injury_notes", row.injury_notes ?? ""),
  );

  // summary and the values in key_facts are encrypted together.
  outcomes["coaching_memory"] = await drain(
    "coaching_memory",
    deadline,
    () =>
      admin
        .from("coaching_memory")
        .select("id, summary, key_facts")
        .not("summary", "like", ENCRYPTED_LIKE)
        .neq("summary", "")
        .limit(PAGE_SIZE),
    (row) =>
      admin
        .from("coaching_memory")
        .update({
          summary: encryptField(row.summary, "coaching_memory.summary"),
          key_facts: encryptKeyFacts(row.key_facts),
        })
        .eq("id", row.id)
        .eq("summary", row.summary),
  );

  // Last: a failed read of health conditions throws (K-043) and ends the run.
  outcomes["profiles.health_conditions"] = await drain(
    "profiles",
    deadline,
    async () => ({
      data: await readSafetyProfile("field-encryption-backfill", () =>
        admin
          .from("profiles")
          .select("id, health_conditions")
          .not("health_conditions", "like", ENCRYPTED_LIKE)
          .neq("health_conditions", "")
          .limit(PAGE_SIZE),
      ),
      error: null,
    }),
    (row) =>
      admin
        .from("profiles")
        .update({
          health_conditions: encryptField(row.health_conditions, "profiles.health_conditions"),
        })
        .eq("id", row.id)
        .eq("health_conditions", row.health_conditions ?? ""),
  );

  // Sign-up allergies (health data) are encrypted like health conditions.
  outcomes["profiles.allergies"] = await drain(
    "profiles",
    deadline,
    async () => ({
      data: await readSafetyProfile("field-encryption-backfill.allergies", () =>
        admin
          .from("profiles")
          .select("id, allergies")
          .not("allergies", "like", ENCRYPTED_LIKE)
          .neq("allergies", "")
          .limit(PAGE_SIZE),
      ),
      error: null,
    }),
    (row) =>
      admin
        .from("profiles")
        .update({ allergies: encryptField(row.allergies, "profiles.allergies") })
        .eq("id", row.id)
        .eq("allergies", row.allergies ?? ""),
  );

  const encrypted: Record<string, number> = {};
  let errors = 0;
  let complete = true;
  for (const [name, outcome] of Object.entries(outcomes)) {
    encrypted[name] = outcome.encrypted;
    errors += outcome.errors;
    if (!outcome.done) complete = false;
  }
  return { enabled: true, encrypted, complete, errors };
}
