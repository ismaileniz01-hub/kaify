/**
 * Central AI cost controls — SERVER ONLY.
 *
 * One place to tune provider spend WITHOUT degrading quality. Every value is a
 * completion (output) token ceiling unless noted, and each can be overridden in
 * production via an env var for live tuning with no code change.
 *
 * Why caps improve quality *and* cost: a coach that texts like a human sends
 * short, warm messages — an uncapped model tends to ramble, which is both more
 * expensive and less human. The ceilings below are generous enough that normal
 * replies are never truncated.
 */

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

export const TOKEN_BUDGET = {
  /** Main coach chat reply (stream). */
  chatReply: envInt("AI_MAX_CHAT_TOKENS", 800),
  /** Image analysis → personalized summary (synthesis). */
  synthesis: envInt("AI_MAX_SYNTHESIS_TOKENS", 700),
  /**
   * Vision JSON (quality + observations). Must leave headroom above thinking
   * tokens: both providers count them here and would otherwise return nothing
   * (Maya/Leo photo hard-fail).
   */
  visionJson: envInt("AI_MAX_VISION_TOKENS", 8192),
  /** Structured card JSON (workout / meal / daily summary). */
  structuredCard: envInt("AI_MAX_CARD_TOKENS", 900),
  /** Analytics extraction JSON (small). */
  analytics: envInt("AI_MAX_ANALYTICS_TOKENS", 120),
  /** Memory condensation summary. */
  memory: envInt("AI_MAX_MEMORY_TOKENS", 350),
  /** Team meeting turn. */
  teamChat: envInt("AI_MAX_TEAM_TOKENS", 700),
  /** Home screen motivational copy. */
  homeCopy: envInt("AI_MAX_HOME_TOKENS", 120),
} as const;

export const CONTEXT_BUDGET = {
  /**
   * Fewest recent chat messages sent as context on each message. Older facts
   * are carried by condensed memory. History is resent every turn but read
   * from the prompt cache at a tenth of the input price, so 16 (~8 exchanges)
   * costs less than 8 uncached did. 16 is also the floor: an older
   * production setting of 8 (the previous default) must not shrink it.
   */
  historyTurns: Math.max(envInt("AI_CONTEXT_TURNS", 16), 16),
  /**
   * The history window starts only at multiples of this many messages, so it
   * stays byte-identical for several exchanges and Claude reads it from the
   * prompt cache. The coach sees between historyTurns and
   * historyTurns + historyStep - 1 recent messages.
   */
  historyStep: envInt("AI_CONTEXT_TURNS_STEP", 8),
  /** Max characters of condensed memory injected per request. */
  memoryChars: envInt("AI_MEMORY_CHARS", 1200),
  /**
   * Cap each historical user/coach message when building context. Long past
   * replies (Markdown essays) are the silent token killer — trim the tail only.
   */
  historyUserChars: envInt("AI_HISTORY_USER_CHARS", 400),
  historyCoachChars: envInt("AI_HISTORY_COACH_CHARS", 600),
} as const;
