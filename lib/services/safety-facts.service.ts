/**
 * Permanent safety facts (user_safety_facts): allergies, intolerances,
 * injuries, health conditions, medication, pregnancy and dietary
 * restrictions the user told a coach in chat.
 *
 * They never expire and are never overwritten: a second allergy is added next
 * to the first. Deleting the chat message keeps them. Every prompt that can
 * give food, recipe or training advice reads them (chat, photo analysis,
 * team meeting).
 */

import { readSafetyProfile } from "@/lib/kaios/context/safety-profile";
import {
  extractSafetyFacts,
  formatSafetyFactLines,
  normalizeSafetyValue,
  SAFETY_FACT_KINDS,
  type SafetyFact,
  type SafetyFactKind,
} from "@/lib/kaios/memory/safety-facts";
import { isPoisonMemory } from "@/lib/kaios/memory/sanitize";
import { logger } from "@/lib/logger";
import { decryptSafetyField, encryptField } from "@/lib/security/field-crypto";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";

const KIND_SET = new Set<string>(SAFETY_FACT_KINDS);
/** Generous: a user with many conditions still has all of them read. */
const LOAD_LIMIT = 200;

type FactRow = { kind: string; value: string; created_at: string };

/**
 * Before the migration is applied the table does not exist. Chat must keep
 * working then (profile allergies still reach the prompt), so that one error
 * reads as "no facts yet" and is logged loudly.
 */
function isMissingTable(error: { code?: string; message?: string }): boolean {
  return (
    error.code === "42P01" ||
    error.code === "PGRST205" ||
    /could not find the table|relation .*user_safety_facts.* does not exist/i.test(
      error.message ?? "",
    )
  );
}

function rowsToFacts(rows: FactRow[] | null): SafetyFact[] {
  const facts: SafetyFact[] = [];
  for (const row of rows ?? []) {
    if (!KIND_SET.has(row.kind)) continue;
    const value = decryptSafetyField(row.value, "user_safety_facts.value");
    if (!value || !value.trim()) continue;
    facts.push({ kind: row.kind as SafetyFactKind, value, createdAt: row.created_at });
  }
  return facts;
}

/**
 * All stored safety facts of a user. Like the profile read (K-043), a failed
 * read is retried once and then fails the request: answering without a known
 * allergy is worse than not answering.
 */
export async function loadSafetyFacts(
  admin: AdminSupabaseClient,
  userId: string,
): Promise<SafetyFact[]> {
  const first = await admin
    .from("user_safety_facts")
    .select("kind, value, created_at")
    .eq("user_id", userId)
    .order("created_at", { ascending: false })
    .limit(LOAD_LIMIT);
  if (first.error && isMissingTable(first.error)) {
    logger.error("[safety-facts] table missing; apply migration 20261220130000", {
      error: first.error.message,
    });
    return [];
  }
  if (!first.error) return rowsToFacts(first.data);
  const rows = await readSafetyProfile("safety_facts", () =>
    admin
      .from("user_safety_facts")
      .select("kind, value, created_at")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(LOAD_LIMIT),
  );
  return rowsToFacts(rows);
}

/** USER_CONTEXT lines for stored facts plus facts in the current message. */
export function safetyFactLinesForPrompt(
  stored: SafetyFact[],
  currentMessage?: string,
): string[] {
  const current = currentMessage ? extractSafetyFacts(currentMessage) : [];
  // Facts from this turn first: they are the newest.
  const stamped = current.map((f) => ({ ...f, createdAt: new Date().toISOString() }));
  return formatSafetyFactLines([...stamped, ...stored]);
}

/**
 * Stores facts that are not stored yet. Never deletes or overwrites.
 * Returns how many rows were added.
 */
export async function saveSafetyFacts(
  admin: AdminSupabaseClient,
  params: {
    userId: string;
    facts: SafetyFact[];
    source?: "chat" | "backfill";
    sourceMessageId?: string | null;
    existing?: SafetyFact[];
  },
): Promise<number> {
  const candidates = params.facts.filter(
    (fact) =>
      !isPoisonMemory({ kind: "fact", source: "safety", text: fact.value }),
  );
  if (candidates.length === 0) return 0;
  const existing = params.existing ?? (await loadSafetyFacts(admin, params.userId));
  const known = new Set(existing.map((f) => `${f.kind}|${normalizeSafetyValue(f.value)}`));
  const rows = [];
  for (const fact of candidates) {
    const key = `${fact.kind}|${normalizeSafetyValue(fact.value)}`;
    if (known.has(key)) continue;
    known.add(key);
    rows.push({
      user_id: params.userId,
      kind: fact.kind,
      value: encryptField(fact.value, "user_safety_facts.value"),
      source: params.source ?? "chat",
      source_message_id: params.sourceMessageId ?? null,
    });
  }
  if (rows.length === 0) return 0;
  const { error } = await admin.from("user_safety_facts").insert(rows);
  if (error) {
    logger.error("[safety-facts] insert failed", { error: error.message, count: rows.length });
    return 0;
  }
  return rows.length;
}

/**
 * Extract and store the safety facts in one user message. Safe to call from
 * `after()`: never throws.
 */
export async function persistSafetyFactsFromMessage(
  admin: AdminSupabaseClient,
  params: { userId: string; userMessage: string; sourceMessageId?: string | null },
): Promise<number> {
  try {
    const facts = extractSafetyFacts(params.userMessage);
    if (facts.length === 0) return 0;
    return await saveSafetyFacts(admin, {
      userId: params.userId,
      facts,
      source: "chat",
      sourceMessageId: params.sourceMessageId ?? null,
    });
  } catch (error) {
    logger.error("[safety-facts] persist failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return 0;
  }
}
