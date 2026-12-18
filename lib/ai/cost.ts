/**
 * AI provider pricing — SERVER ONLY.
 *
 * Costs are estimated from env-tunable rates (USD per 1M tokens). Defaults reflect
 * public Claude Haiku 5.5 / Gemini 3.5 Flash-Lite list pricing; override in production when
 * your contract differs.
 */

export type AiProvider = "anthropic" | "gemini";

export type TokenUsageInput = {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  /** Input read from the prompt cache — billed far cheaper than fresh input. */
  prompt_cache_hit_tokens?: number;
  /** Input written to the prompt cache — billed above fresh input. */
  prompt_cache_write_tokens?: number;
};

const MICRO = 1_000_000;

function envRate(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

/** USD per 1M input tokens. */
export function inputRatePer1M(provider: AiProvider): number {
  if (provider === "anthropic") {
    return envRate("AI_COST_CLAUDE_INPUT_PER_1M", 0.1);
  }
  return envRate("AI_COST_GEMINI_INPUT_PER_1M", 0.3);
}

/** USD per 1M output tokens. */
export function outputRatePer1M(provider: AiProvider): number {
  if (provider === "anthropic") {
    return envRate("AI_COST_CLAUDE_OUTPUT_PER_1M", 0.5);
  }
  return envRate("AI_COST_GEMINI_OUTPUT_PER_1M", 2.5);
}

/** USD per 1M input tokens read from the cache (Claude: 10% of fresh input). */
export function cacheHitRatePer1M(provider: AiProvider): number {
  if (provider === "anthropic") {
    return envRate("AI_COST_CLAUDE_CACHE_HIT_PER_1M", 0.01);
  }
  return inputRatePer1M(provider);
}

/** USD per 1M input tokens written to the cache (Claude: 125% of fresh input). */
export function cacheWriteRatePer1M(provider: AiProvider): number {
  if (provider === "anthropic") {
    return envRate("AI_COST_CLAUDE_CACHE_WRITE_PER_1M", 0.125);
  }
  return inputRatePer1M(provider);
}

/** Default vision call estimate when Gemini omits usage metadata. */
export function geminiVisionTokenEstimate(): number {
  const raw = Number.parseInt(process.env.AI_COST_GEMINI_VISION_EST_TOKENS ?? "", 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 1200;
}

/**
 * Estimates USD cost and returns micro-dollars (6 decimal places) for storage.
 */
export function estimateCostMicroUsd(
  provider: AiProvider,
  usage: TokenUsageInput,
): { promptTokens: number; completionTokens: number; totalTokens: number; usdMicro: number } {
  let prompt = usage.prompt_tokens ?? 0;
  let completion = usage.completion_tokens ?? 0;
  const total = usage.total_tokens ?? prompt + completion;

  if (total > 0 && prompt === 0 && completion === 0) {
    // Heuristic split when only total is known (typical chat ~70/30).
    prompt = Math.round(total * 0.7);
    completion = total - prompt;
  }

  // Split prompt tokens into cache reads, cache writes and fresh input.
  const cacheHit = Math.min(Math.max(usage.prompt_cache_hit_tokens ?? 0, 0), prompt);
  const cacheWrite = Math.min(
    Math.max(usage.prompt_cache_write_tokens ?? 0, 0),
    prompt - cacheHit,
  );
  const freshInput = prompt - cacheHit - cacheWrite;

  const inputUsd =
    (freshInput / MICRO) * inputRatePer1M(provider) +
    (cacheHit / MICRO) * cacheHitRatePer1M(provider) +
    (cacheWrite / MICRO) * cacheWriteRatePer1M(provider);
  const outputUsd = (completion / MICRO) * outputRatePer1M(provider);
  const usdMicro = Math.round((inputUsd + outputUsd) * MICRO);

  return {
    promptTokens: prompt,
    completionTokens: completion,
    totalTokens: total,
    usdMicro,
  };
}

export function microToUsd(micro: number): number {
  return Math.round((micro / MICRO) * 10000) / 10000;
}

/** Daily token threshold per user before anomaly flag (env override). */
export function userDailyTokenAlertThreshold(): number {
  const raw = Number.parseInt(process.env.AI_COST_USER_DAILY_TOKENS_ALERT ?? "", 10);
  return Number.isFinite(raw) && raw > 0 ? raw : 80_000;
}

/** Global daily spend multiplier vs 7-day average to trigger alert. */
/**
 * K-004: a spend "anomaly" relative to a tiny 7-day average (a few cents) was
 * enough for one user to switch AI off for everyone. Below this absolute
 * daily spend the anomaly check never trips degraded mode.
 */
export function dailyAnomalyMinUsd(): number {
  const raw = Number.parseFloat(process.env.AI_COST_DAILY_ANOMALY_MIN_USD ?? "");
  return Number.isFinite(raw) && raw >= 0 ? raw : 5;
}

export function dailyAnomalyMultiplier(): number {
  const raw = Number.parseFloat(process.env.AI_COST_DAILY_ANOMALY_MULTIPLIER ?? "");
  return Number.isFinite(raw) && raw > 1 ? raw : 3;
}
