/**
 * One-time (idempotent) move of safety facts told before user_safety_facts
 * existed. Runs inside the daily cleanup cron until done:
 *
 * 1. coaching_memory keyed rows (allergy, injury, diet preference) of any
 *    age. The chat path stopped reading them after 90 days.
 * 2. Every user chat message still stored, through the same extractor the
 *    chat path uses. This also recovers an allergy that a later allergy
 *    overwrote in coaching_memory (one row per key).
 *
 * Saving skips facts the user already has, so a rerun adds nothing.
 */

import { cacheGet, cacheSet } from "@/lib/cache";
import { logger } from "@/lib/logger";
import {
  extractSafetyFacts,
  type SafetyFact,
} from "@/lib/kaios/memory/safety-facts";
import { decryptMemoryRow, decryptMessageRows } from "@/lib/security/field-crypto";
import { loadSafetyFacts, saveSafetyFacts } from "@/lib/services/safety-facts.service";
import type { AdminSupabaseClient } from "@/lib/supabase/admin";

const PAGE_SIZE = 200;
const CURSOR_KEY = "cron:safety-facts-backfill:cursor:v1";
const CURSOR_TTL_SECONDS = 60 * 60 * 24 * 365;

type Phase = "memory" | "chat" | "done";
type Cursor = { phase: Phase; afterId: string | null };

export type SafetyFactsBackfillResult = {
  phase: Phase;
  scanned: number;
  added: number;
  complete: boolean;
  errors: number;
};

const DIET_RESTRICTIONS = new Set(["vegan", "vejetaryen", "vegetarian", "pescatarian", "halal"]);

/** A keyed coaching_memory fact as a safety fact, or null when it is not one. */
export function safetyFactFromMemoryKey(key: string, value: string): SafetyFact | null {
  const v = value.trim();
  if (!v) return null;
  if (key === "allergy") return { kind: "allergy", value: `allergy: ${v}` };
  if (key === "injury") return { kind: "injury", value: `injury or pain: ${v}` };
  if (key === "diet_preference" && DIET_RESTRICTIONS.has(v.toLowerCase())) {
    return { kind: "diet_restriction", value: `diet: ${v}` };
  }
  return null;
}

async function saveForUsers(
  admin: AdminSupabaseClient,
  byUser: Map<string, Array<{ fact: SafetyFact; sourceMessageId: string | null }>>,
): Promise<number> {
  let added = 0;
  for (const [userId, items] of byUser) {
    const existing = await loadSafetyFacts(admin, userId);
    for (const item of items) {
      const n = await saveSafetyFacts(admin, {
        userId,
        facts: [item.fact],
        source: "backfill",
        sourceMessageId: item.sourceMessageId,
        existing,
      });
      if (n > 0) existing.push(item.fact);
      added += n;
    }
  }
  return added;
}

function push(
  map: Map<string, Array<{ fact: SafetyFact; sourceMessageId: string | null }>>,
  userId: string,
  fact: SafetyFact,
  sourceMessageId: string | null,
): void {
  const list = map.get(userId) ?? [];
  list.push({ fact, sourceMessageId });
  map.set(userId, list);
}

export async function runSafetyFactsBackfill(
  admin: AdminSupabaseClient,
  budgetMs = 15_000,
): Promise<SafetyFactsBackfillResult> {
  const deadline = Date.now() + budgetMs;
  const saved = await cacheGet<Cursor>(CURSOR_KEY);
  let cursor: Cursor = saved ?? { phase: "memory", afterId: null };
  let scanned = 0;
  let added = 0;
  let errors = 0;

  while (cursor.phase !== "done" && Date.now() < deadline) {
    const byUser = new Map<string, Array<{ fact: SafetyFact; sourceMessageId: string | null }>>();
    let lastId: string | null = null;
    let pageSize = 0;

    if (cursor.phase === "memory") {
      let query = admin
        .from("coaching_memory")
        .select("id, user_id, summary, key_facts, source_message_id")
        .not("key_facts", "eq", "{}")
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      if (cursor.afterId) query = query.gt("id", cursor.afterId);
      const { data, error } = await query;
      if (error) {
        errors += 1;
        logger.warn("[safety-facts-backfill] memory select failed", { error: error.message });
        break;
      }
      for (const raw of data ?? []) {
        const row = decryptMemoryRow(raw);
        lastId = row.id;
        const facts = row.key_facts as Record<string, unknown> | null;
        for (const [key, value] of Object.entries(facts ?? {})) {
          if (typeof value !== "string") continue;
          const fact = safetyFactFromMemoryKey(key, value);
          if (fact) push(byUser, row.user_id, fact, row.source_message_id ?? null);
        }
      }
      pageSize = data?.length ?? 0;
    } else {
      let query = admin
        .from("chat_messages")
        .select("id, user_id, content")
        .eq("sender", "user")
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      if (cursor.afterId) query = query.gt("id", cursor.afterId);
      const { data, error } = await query;
      if (error) {
        errors += 1;
        logger.warn("[safety-facts-backfill] chat select failed", { error: error.message });
        break;
      }
      for (const row of decryptMessageRows(data ?? [])) {
        lastId = row.id;
        if (typeof row.content !== "string") continue;
        for (const fact of extractSafetyFacts(row.content)) {
          push(byUser, row.user_id, fact, row.id);
        }
      }
      pageSize = data?.length ?? 0;
    }

    scanned += pageSize;
    added += await saveForUsers(admin, byUser);

    if (pageSize < PAGE_SIZE) {
      cursor = { phase: cursor.phase === "memory" ? "chat" : "done", afterId: null };
    } else {
      cursor = { phase: cursor.phase, afterId: lastId };
    }
  }

  if (!saved || saved.phase !== cursor.phase || saved.afterId !== cursor.afterId) {
    await cacheSet(CURSOR_KEY, cursor, CURSOR_TTL_SECONDS);
  }
  if (added > 0) logger.info("[safety-facts-backfill] facts added", { added, scanned });
  return { phase: cursor.phase, scanned, added, complete: cursor.phase === "done", errors };
}
