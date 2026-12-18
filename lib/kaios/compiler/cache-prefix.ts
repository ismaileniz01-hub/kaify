/**
 * Prompt cache: the first system turn is the same for a coach + locale and is
 * read back at a tenth of the price. Target ≥80% of input tokens in it.
 */

import { estimateTextTokens } from "@/lib/kaios/telemetry/tokens";
import type { ChatTurn } from "@/lib/ai/types";

export const PREFIX_HIT_TARGET = 0.8;
export const CACHE_PREFIX_VERSION = "kaios.cache.v1";

export function prefixHitRatio(prefixTokens: number, totalTokens: number): number {
  if (!(totalTokens > 0)) return 1;
  return prefixTokens / totalTokens;
}

export function maxVolatileTokens(prefixTokens: number): number {
  if (!(prefixTokens > 0)) return 0;
  return Math.max(
    0,
    Math.floor((prefixTokens * (1 - PREFIX_HIT_TARGET)) / PREFIX_HIT_TARGET),
  );
}

export function trimTurnsToTokenBudget(
  turns: ChatTurn[],
  maxTokens: number,
): ChatTurn[] {
  if (maxTokens <= 0 || turns.length === 0) return [];
  const kept: ChatTurn[] = [];
  let used = 0;
  for (let i = turns.length - 1; i >= 0; i -= 1) {
    const turn = turns[i];
    if (!turn) continue;
    const cost = estimateTextTokens(turn.content);
    if (kept.length > 0 && used + cost > maxTokens) break;
    kept.unshift(turn);
    used += cost;
  }
  return kept;
}
