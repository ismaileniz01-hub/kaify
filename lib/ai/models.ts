/**
 * Canonical KAIOS provider/model IDs.
 *
 * Coach logic must not embed vendor model strings. Adapters read these
 * defaults (overridable via env). Unknown IDs fail closed at config load.
 *
 * Claude writes the coach replies. Gemini reads the photos; Claude reads a
 * photo only for an under-18 body scan. Each is the other's backup.
 */

export const CLAUDE_DEFAULT_MODEL = "claude-haiku-5-5";

/** Env may only select from this list — obsolete/typo IDs are loud failures. */
export const CLAUDE_ALLOWED_MODELS = ["claude-haiku-5-5"] as const;

/** How much Claude thinks before it answers. */
export const CLAUDE_EFFORTS = ["low", "medium", "high"] as const;
export type ClaudeEffort = (typeof CLAUDE_EFFORTS)[number];
/** Product decision (Dec 18): medium for now, low if it feels slow. */
export const CLAUDE_DEFAULT_CHAT_EFFORT: ClaudeEffort = "medium";
/** Claude reads only under-18 body scans; those think on high. */
export const CLAUDE_DEFAULT_VISION_EFFORT: ClaudeEffort = "high";

/**
 * Backup model. Google shut down gemini-2.5-flash on 2026-12-01.
 * Pin a GA ID — do not rely on `-latest` aliases for canary/prod.
 */
export const GEMINI_DEFAULT_MODEL = "gemini-3.5-flash-lite";

export const GEMINI_ALLOWED_MODELS = [
  "gemini-3.5-flash-lite",
  /** Still accepted so that an older production setting keeps booting. */
  "gemini-2.5-flash",
  "gemini-2.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-flash-latest",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
] as const;

/**
 * Gemini IDs Google has shut down. An old production setting that still names
 * one would make every photo call fail, so it is read as the default model
 * instead (the photo model chosen on Dec 17 is Gemini 3.5 Flash-Lite).
 */
export const GEMINI_RETIRED_MODELS: readonly string[] = [
  "gemini-2.5-flash",
  "gemini-2.0-flash",
  "gemini-2.0-flash-lite",
];

/** The Gemini model to call for a configured ID (retired IDs map to the default). */
export function resolveGeminiModel(configured: string | undefined | null): string {
  const id = (configured ?? "").trim();
  if (!id || GEMINI_RETIRED_MODELS.includes(id)) return GEMINI_DEFAULT_MODEL;
  return id;
}

export type ClaudeAllowedModel = (typeof CLAUDE_ALLOWED_MODELS)[number];
export type GeminiAllowedModel = (typeof GEMINI_ALLOWED_MODELS)[number];

export function isAllowedClaudeModel(model: string): model is ClaudeAllowedModel {
  return (CLAUDE_ALLOWED_MODELS as readonly string[]).includes(model);
}

export function isAllowedGeminiModel(model: string): model is GeminiAllowedModel {
  return (GEMINI_ALLOWED_MODELS as readonly string[]).includes(model);
}

/**
 * Thinking depth for vision JSON. LOW is the product contract: Gemini 3
 * thinking tokens share maxOutputTokens with the JSON and add latency, and
 * MEDIUM caused empty candidates in Aug 2026. Gemini 3 maps this to `thinkingLevel`;
 * Gemini 2.5 Flash maps it to `thinkingBudget`. Override only via
 * GEMINI_THINKING_LEVEL if the value is in GEMINI_THINKING_LEVELS.
 */
export const GEMINI_THINKING_LEVELS = ["MINIMAL", "LOW", "MEDIUM", "HIGH"] as const;
export type GeminiThinkingLevel = (typeof GEMINI_THINKING_LEVELS)[number];
export const GEMINI_DEFAULT_THINKING_LEVEL: GeminiThinkingLevel = "LOW";

/**
 * Gemini 2.5 Flash thinks by default (budget 8192). Vision JSON must keep
 * thinking off so candidates are not empty and photo calls stay under the
 * function deadline. Lite already defaults thinking off.
 */
export const GEMINI_25_FLASH_THINKING_BUDGET = {
  MINIMAL: 0,
  LOW: 0,
  /** Vision returns strict JSON — thinking tokens steal the output budget and time out. */
  MEDIUM: 0,
  HIGH: 4096,
} as const satisfies Record<GeminiThinkingLevel, number>;

export function gemini25ThinkingBudget(level: GeminiThinkingLevel): number {
  return GEMINI_25_FLASH_THINKING_BUDGET[level];
}

/** Gemini 3.x REST: omit sampling params; set thinkingLevel instead of thinkingBudget. */
export function isGemini3Model(model: string): boolean {
  return model.startsWith("gemini-3");
}

/** Gemini 2.5 Flash (not Lite) — must send thinkingBudget, not thinkingLevel. */
export function isGemini25FlashModel(model: string): boolean {
  return model.startsWith("gemini-2.5-flash") && !model.includes("lite");
}
