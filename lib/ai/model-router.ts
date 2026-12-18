import {
  createChatCompletion,
  generateClaudeJson,
  isRefusal,
  streamChatCompletion,
  type CompletionOptions,
} from "@/lib/ai/claude.client";
import {
  generateGeminiJson,
  generateGeminiText,
  isGeminiConfigured,
} from "@/lib/ai/gemini.client";
import { MIN_QUALITY_SCORE, formatLowQualityUserMessage } from "@/lib/ai/image-quality";
import { computeScoreDrift, type ScoreDrift } from "@/lib/ai/consistency";
import { AiEnvError } from "@/lib/ai/env";
import { AiError } from "@/lib/ai/errors";
import { aiCopy } from "@/lib/ai/ai-copy";
import { logger as aiLogger } from "@/lib/logger";
import {
  ANALYSIS_PERSONAS,
  buildSynthesisMessages,
  type AnalysisKind,
  buildVisionPrompt,
  type AnalysisPersona,
} from "@/lib/ai/personas";
import { scrubModelOutput, wrapUntrustedInput } from "@/lib/ai/prompt-safety";
import { isUsableCoachReply, sanitizeCoachVisibleText } from "@/lib/kaios/coach-retry";
import { TOKEN_BUDGET } from "@/lib/ai/budget";
import { resolveLocale } from "@/lib/i18n/dictionary";
import { buildReplyLanguageDirective } from "@/lib/i18n/reply-language-directive";
import { isReplyLanguageMismatch } from "@/lib/i18n/reply-language-guard";
import {
  interpretVisionEnvelope,
  type ImageQuality,
  type InterpretedVisionEnvelope,
  type MuscleScores,
  type TechnicalAnalysis,
} from "@/lib/validations/analysis.schema";
import type {
  ChatTurn,
  ImageInput,
  StreamEvent,
  TokenUsage,
} from "@/lib/ai/types";
import type { UsageContext } from "@/lib/ai/usage-ledger";

/**
 * ModelRouter: Claude writes every coach reply; Gemini takes over a single turn
 * when Claude cannot answer it. Photos go to Gemini, except an under-18 body
 * scan, which Claude reads on high effort.
 */

export type ImagePipelineParams = {
  userId?: string;
  persona: AnalysisPersona;
  locale: string;
  image: ImageInput;
  previousScores?: MuscleScores | null;
  userNote?: string;
  userState?: string;
  /** The user is under 18: a body scan is read by Claude, never Gemini. */
  under18?: boolean;
  signal?: AbortSignal;
};

export type ImagePipelineResult = {
  quality: ImageQuality;
  analysis: TechnicalAnalysis;
  drift: ScoreDrift[];
  summary: string;
  usage: TokenUsage | null;
  visionCalls: number;
  textCalls: number;
};

/**
 * K-030: one provider alone means an outage or a hung stream takes every coach
 * reply down with it. When Claude fails before it produced any output (timeout,
 * 5xx, open breaker, missing key) and the caller is still waiting, Gemini
 * answers the same turn. Partial replies are never replayed, and a safety
 * decline is never taken to another provider.
 */
function shouldFallBack(error: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return false;
  const unavailable =
    error instanceof AiEnvError ||
    (error instanceof AiError &&
      (error.code === "AI_TIMEOUT" ||
        error.code === "AI_UPSTREAM" ||
        error.code === "AI_CONFIG"));
  return unavailable && isGeminiConfigured();
}

function geminiFallback(
  messages: ChatTurn[],
  options: CompletionOptions | undefined,
  error: unknown,
) {
  const code = errorCode(error);
  // A missing or rejected key does not heal by itself: someone has to act.
  const level = error instanceof AiEnvError || code === "AI_CONFIG" ? "error" : "warn";
  aiLogger[level]("[model-router] Claude failed; answering with Gemini", {
    code,
    operation: options?.usageContext?.operation ?? null,
  });
  return generateGeminiText({
    messages,
    maxTokens: options?.maxTokens,
    temperature: options?.temperature,
    signal: options?.signal,
    usageContext: options?.usageContext,
  });
}

function errorCode(error: unknown): string {
  return error instanceof AiError || error instanceof AiEnvError ? error.code : "unknown";
}

type VisionRequest = {
  prompt: string;
  image: ImageInput;
  signal?: AbortSignal;
  usageContext: UsageContext;
};

export type PhotoReader = "claude" | "gemini";

/**
 * Product decision (Dec 18): Gemini reads every photo. Only an under-18 body
 * scan goes to Claude, and it never goes to Gemini. Claude stands in for an
 * adult's photo only when Gemini has no key, so photos keep working.
 */
export function photoReaderFor(
  kind: AnalysisKind,
  under18: boolean,
  geminiConfigured: boolean,
): PhotoReader {
  if (kind === "body" && under18) return "claude";
  return geminiConfigured ? "gemini" : "claude";
}

function readOnce(
  request: VisionRequest,
  reader: PhotoReader,
  second: boolean,
): Promise<unknown> {
  if (reader === "gemini") {
    return generateGeminiJson({
      ...request,
      temperature: 0.2,
      ...(second ? { thinkingLevel: "MINIMAL" as const } : {}),
    });
  }
  // First look uses the configured effort (high); the second look is quicker.
  return generateClaudeJson(second ? { ...request, effort: "medium" } : request);
}

/**
 * One photo reading, plus at most one second look, by the same reader, when the
 * first failed or came back unusable.
 */
async function readPhoto(
  request: VisionRequest,
  kind: AnalysisKind,
  reader: PhotoReader,
): Promise<{ interpreted: InterpretedVisionEnvelope; visionCalls: number }> {
  try {
    const raw = await readOnce(request, reader, false);
    const interpreted = interpretVisionEnvelope(raw, MIN_QUALITY_SCORE);
    if (interpreted.status !== "INVALID_PROVIDER_OUTPUT") {
      return { interpreted, visionCalls: 1 };
    }
    aiLogger.warn("[model-router] vision envelope invalid; second look", { kind, reader });
  } catch (error) {
    if (isRefusal(error) || request.signal?.aborted) throw error;
    aiLogger.warn("[model-router] photo reading failed; second look", {
      code: errorCode(error),
      kind,
      reader,
    });
  }
  const raw = await readOnce(request, reader, true);
  return { interpreted: interpretVisionEnvelope(raw, MIN_QUALITY_SCORE), visionCalls: 2 };
}

async function completeWithFallback(
  messages: ChatTurn[],
  options?: CompletionOptions,
): Promise<{ content: string; usage: TokenUsage | null }> {
  try {
    return await createChatCompletion(messages, options);
  } catch (error) {
    if (!shouldFallBack(error, options?.signal)) throw error;
    return geminiFallback(messages, options, error);
  }
}

async function* streamWithFallback(
  messages: ChatTurn[],
  options?: CompletionOptions,
): AsyncGenerator<StreamEvent> {
  let started = false;
  try {
    for await (const event of streamChatCompletion(messages, options)) {
      if (event.type === "delta") started = true;
      yield event;
    }
  } catch (error) {
    if (started || !shouldFallBack(error, options?.signal)) throw error;
    const reply = await geminiFallback(messages, options, error);
    yield { type: "delta", content: reply.content };
    yield { type: "done", usage: reply.usage, finishReason: "stop" };
  }
}

export const ModelRouter = {
  streamText(
    messages: ChatTurn[],
    options?: CompletionOptions,
  ): AsyncGenerator<StreamEvent> {
    return streamWithFallback(messages, options);
  },

  completeText(
    messages: ChatTurn[],
    options?: CompletionOptions,
  ): Promise<{ content: string; usage: TokenUsage | null }> {
    return completeWithFallback(messages, options);
  },

  /**
   * One vision envelope → fail-closed quality → coach synthesis.
   * Insufficient quality stops before the synthesis.
   */
  async analyzeImagePipeline(
    params: ImagePipelineParams,
  ): Promise<ImagePipelineResult> {
    const profile = ANALYSIS_PERSONAS[params.persona];

    const { interpreted, visionCalls } = await readPhoto(
      {
        prompt: buildVisionPrompt(profile.kind, params.userNote),
        image: params.image,
        signal: params.signal,
        usageContext: { userId: params.userId, operation: "vision" },
      },
      profile.kind,
      photoReaderFor(profile.kind, params.under18 === true, isGeminiConfigured()),
    );

    if (interpreted.status === "INVALID_PROVIDER_OUTPUT") {
      aiLogger.error("[model-router] combined vision envelope invalid", {
        kind: profile.kind,
      });
      throw new AiError("AI_BAD_OUTPUT", aiCopy(params.locale, "bad_analysis_output"));
    }
    if (interpreted.status === "INSUFFICIENT_QUALITY") {
      throw new AiError(
        "AI_LOW_QUALITY",
        formatLowQualityUserMessage(params.locale, interpreted.quality),
        {
          status: interpreted.status,
          score: interpreted.quality.score,
          issues: interpreted.quality.issues,
          tips: interpreted.quality.tips,
        },
      );
    }

    const { quality, analysis } = interpreted;

    const drift =
      profile.kind === "body"
        ? computeScoreDrift(params.previousScores ?? null, analysis.scores)
        : [];

    const synth = buildSynthesisMessages({
      persona: params.persona,
      locale: params.locale,
      analysis,
      drift,
      userNote: params.userNote,
      userState: params.userState,
      under18: params.under18 === true,
    });
    const first = await completeWithFallback(synth.messages, {
      temperature: 0.7,
      maxTokens: TOKEN_BUDGET.synthesis,
      signal: params.signal,
      usageContext: params.userId
        ? { userId: params.userId, operation: "synthesis" }
        : { operation: "synthesis" },
    });

    let rawSummary = scrubModelOutput(first.content, synth.canary);
    let usage = first.usage;
    let textCalls = 1;
    if (isReplyLanguageMismatch(rawSummary, params.locale)) {
      const originalSummary = rawSummary;
      try {
        const retry = await completeWithFallback(
          [
            {
              role: "system",
              content: [
                buildReplyLanguageDirective(resolveLocale(params.locale)),
                "Rewrite the supplied coach reply faithfully in the mandatory language. Preserve numbers and safety meaning. Return only the rewritten reply.",
              ].join("\n\n"),
            },
            {
              role: "user",
              content: wrapUntrustedInput("COACH_REPLY_TO_REWRITE", rawSummary),
            },
          ],
          {
            temperature: 0.2,
            maxTokens: TOKEN_BUDGET.synthesis,
            signal: params.signal,
            usageContext: params.userId
              ? { userId: params.userId, operation: "synthesis" }
              : { operation: "synthesis" },
          },
        );
        textCalls += 1;
        rawSummary = retry.content;
        if (usage && retry.usage) {
          usage = {
            prompt_tokens: usage.prompt_tokens + retry.usage.prompt_tokens,
            completion_tokens:
              usage.completion_tokens + retry.usage.completion_tokens,
            total_tokens: usage.total_tokens + retry.usage.total_tokens,
          };
        } else {
          usage = retry.usage ?? usage;
        }
      } catch (error) {
        aiLogger.warn("[model-router] photo language rewrite failed; keeping original", {
          error: error instanceof Error ? error.message : "unknown",
        });
        rawSummary = originalSummary;
      }
      if (
        isReplyLanguageMismatch(rawSummary, params.locale) &&
        isUsableCoachReply(originalSummary)
      ) {
        rawSummary = originalSummary;
      }
    }

    const summary = sanitizeCoachVisibleText(
      rawSummary,
      params.locale,
      params.persona,
    );

    return {
      quality,
      analysis,
      drift,
      summary,
      usage,
      visionCalls,
      textCalls,
    };
  },
};
