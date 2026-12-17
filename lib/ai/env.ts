import { z } from "zod";
import {
  CLAUDE_ALLOWED_MODELS,
  CLAUDE_DEFAULT_CHAT_EFFORT,
  CLAUDE_DEFAULT_MODEL,
  CLAUDE_DEFAULT_VISION_EFFORT,
  CLAUDE_EFFORTS,
  GEMINI_ALLOWED_MODELS,
  GEMINI_DEFAULT_MODEL,
  GEMINI_DEFAULT_THINKING_LEVEL,
  GEMINI_THINKING_LEVELS,
  isAllowedClaudeModel,
  isAllowedGeminiModel,
  type GeminiThinkingLevel,
} from "@/lib/ai/models";

/**
 * AI provider configuration — SERVER ONLY.
 *
 * Keys live exclusively in `.env.local` (git-ignored). These helpers validate
 * presence/shape with Zod and refuse placeholder values. They must never be
 * imported from a Client Component; `assertServerRuntime()` guards against it.
 */

const PLACEHOLDER_PATTERNS = ["your_", "_here", "changeme", "replace_me"] as const;

function isPlaceholderValue(value: string): boolean {
  const normalized = value.trim().toLowerCase();
  if (normalized.length === 0) {
    return true;
  }
  return PLACEHOLDER_PATTERNS.some((pattern) => normalized.includes(pattern));
}

function keySchema(name: string) {
  return z
    .string()
    .trim()
    .min(1, `${name} is required`)
    .refine((value) => !isPlaceholderValue(value), `${name} is still a placeholder`);
}

export class AiEnvError extends Error {
  readonly code = "AI_ENV_INVALID";

  constructor(message: string) {
    super(message);
    this.name = "AiEnvError";
  }
}

function formatZodError(error: z.ZodError): string {
  return error.issues.map((issue) => issue.message).join("; ");
}

export function assertServerRuntime(caller: string): void {
  if (typeof window !== "undefined") {
    throw new AiEnvError(
      `${caller} must only run on the server. AI provider keys must never reach the browser.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Claude (chat, photos and all other text)
// ---------------------------------------------------------------------------

const claudeConfigSchema = z.object({
  apiKey: keySchema("ANTHROPIC_API_KEY"),
  model: z
    .string()
    .refine(
      isAllowedClaudeModel,
      `CLAUDE_MODEL must be one of: ${CLAUDE_ALLOWED_MODELS.join(", ")}`,
    ),
  chatEffort: z.enum(CLAUDE_EFFORTS),
  visionEffort: z.enum(CLAUDE_EFFORTS),
});

export type ClaudeConfig = z.infer<typeof claudeConfigSchema>;

export function getClaudeConfig(): ClaudeConfig {
  assertServerRuntime("getClaudeConfig");

  const parsed = claudeConfigSchema.safeParse({
    apiKey: process.env.ANTHROPIC_API_KEY ?? "",
    model: process.env.CLAUDE_MODEL?.trim() || CLAUDE_DEFAULT_MODEL,
    chatEffort: process.env.CLAUDE_CHAT_EFFORT?.trim() || CLAUDE_DEFAULT_CHAT_EFFORT,
    visionEffort: process.env.CLAUDE_VISION_EFFORT?.trim() || CLAUDE_DEFAULT_VISION_EFFORT,
  });
  if (!parsed.success) {
    throw new AiEnvError(formatZodError(parsed.error));
  }
  return parsed.data;
}

// ---------------------------------------------------------------------------
// Gemini (backup)
// ---------------------------------------------------------------------------

const geminiConfigSchema = z.object({
  apiKey: keySchema("GEMINI_API_KEY"),
  model: z
    .string()
    .min(1, "GEMINI_MODEL is required")
    .refine(
      isAllowedGeminiModel,
      `GEMINI_MODEL must be one of: ${GEMINI_ALLOWED_MODELS.join(", ")}`,
    ),
  thinkingLevel: z.enum(GEMINI_THINKING_LEVELS),
});

export type GeminiConfig = z.infer<typeof geminiConfigSchema>;

export function getGeminiConfig(): GeminiConfig {
  assertServerRuntime("getGeminiConfig");

  const candidate = {
    apiKey: process.env.GEMINI_API_KEY ?? "",
    model: (process.env.GEMINI_MODEL ?? GEMINI_DEFAULT_MODEL).trim(),
    thinkingLevel: (process.env.GEMINI_THINKING_LEVEL ?? GEMINI_DEFAULT_THINKING_LEVEL)
      .trim()
      .toUpperCase() as GeminiThinkingLevel,
  };

  const parsed = geminiConfigSchema.safeParse(candidate);
  if (!parsed.success) {
    throw new AiEnvError(formatZodError(parsed.error));
  }
  return parsed.data;
}
