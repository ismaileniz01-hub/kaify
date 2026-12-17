import { getGeminiConfig } from "@/lib/ai/env";
import { AiError } from "@/lib/ai/errors";
import { TOKEN_BUDGET } from "@/lib/ai/budget";
import { extractFirstJsonObjectLenient } from "@/lib/ai/extract-json";
import { logger as geminiLogger } from "@/lib/logger";
import {
  GEMINI_DEFAULT_THINKING_LEVEL,
  gemini25ThinkingBudget,
  isGemini25FlashModel,
  isGemini3Model,
  type GeminiThinkingLevel,
} from "@/lib/ai/models";
import { resilient, classifyStatus, UpstreamHttpError } from "@/lib/resilience";
import type { ChatTurn, ImageInput } from "@/lib/ai/types";
import type { TokenUsage } from "@/lib/ai/types";
import type { UsageContext } from "@/lib/ai/usage-ledger";
import { geminiEstimatedUsage, recordAiUsage } from "@/lib/ai/usage-ledger";

/**
 * Gemini client (Generative Language API).
 *
 * Role in the hybrid engine: ALL vision/measurement work — muscle-group
 * scoring and food macro analysis. Output is ALWAYS strict JSON (token saving),
 * enforced via `responseMimeType: application/json`. Callers validate the
 * parsed object with a Zod schema before use.
 */

const DEFAULT_TIMEOUT_MS = 60_000;
const GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta";

type GeminiPart = { text?: string; thought?: boolean };
type GeminiCandidate = {
  content?: { parts?: GeminiPart[] };
  finishReason?: string;
};
type GeminiUsageMetadata = {
  promptTokenCount?: number;
  candidatesTokenCount?: number;
  totalTokenCount?: number;
  thoughtsTokenCount?: number;
};

type GeminiResponse = {
  candidates?: GeminiCandidate[];
  promptFeedback?: { blockReason?: string };
  usageMetadata?: GeminiUsageMetadata;
};

/**
 * Visible answer text only — never concatenate thought/summary parts into the
 * JSON payload (thinking models return mixed parts; joining them breaks
 * Maya/Leo photo analysis with AI_BAD_OUTPUT).
 */
export function extractGeminiAnswerText(
  parts: GeminiPart[] | undefined,
): string {
  if (!parts?.length) return "";
  const hasThoughtFlag = parts.some((part) => part.thought === true);
  if (hasThoughtFlag) {
    return parts
      .filter((part) => !part.thought)
      .map((part) => part.text ?? "")
      .join("")
      .trim();
  }
  if (parts.length === 1) return (parts[0]?.text ?? "").trim();
  for (const part of parts) {
    const text = (part.text ?? "").trim();
    if (text.startsWith("{") || text.startsWith("```")) return text;
  }
  return parts
    .map((part) => part.text ?? "")
    .join("")
    .trim();
}

/** REST generateContent config: Gemini 3 uses thinkingLevel; 2.5 Flash uses thinkingBudget. */
export function buildGeminiGenerationConfig(
  model: string,
  options?: {
    temperature?: number;
    thinkingLevel?: GeminiThinkingLevel;
    maxOutputTokens?: number;
  },
): Record<string, unknown> {
  const generationConfig: Record<string, unknown> = {
    responseMimeType: "application/json",
    // Thinking tokens count against this budget. Without headroom, Gemini
    // returns empty candidates (finishReason MAX_TOKENS) and photo analysis fails.
    maxOutputTokens: options?.maxOutputTokens ?? TOKEN_BUDGET.visionJson,
  };
  const thinkingLevel = options?.thinkingLevel ?? GEMINI_DEFAULT_THINKING_LEVEL;
  if (isGemini3Model(model)) {
    generationConfig.thinkingConfig = {
      thinkingLevel: thinkingLevel.toLowerCase(),
    };
    return generationConfig;
  }
  generationConfig.temperature = options?.temperature ?? 0.2;
  if (isGemini25FlashModel(model)) {
    generationConfig.thinkingConfig = {
      thinkingBudget: gemini25ThinkingBudget(thinkingLevel),
    };
  }
  return generationConfig;
}

export type GeminiImagePartCasing = "camel" | "proto";

export function isGeminiUnknownImageFieldError(status: number, body: string): boolean {
  if (status !== 400) return false;
  return /unknown name ["']?(inline_data|inlineData|mime_type|mimeType)/i.test(body);
}

/**
 * REST Part JSON is proto3 camelCase (`inlineData` / `mimeType`).
 * Snake_case (`inline_data`) is the protobuf field name — some Gemini
 * backends reject one or the other with HTTP 400.
 */
export function buildGeminiUserParts(
  prompt: string,
  image?: ImageInput,
  casing: GeminiImagePartCasing = "camel",
): Array<Record<string, unknown>> {
  const parts: Array<Record<string, unknown>> = [{ text: prompt }];
  if (image) {
    parts.push(
      casing === "proto"
        ? {
            inline_data: {
              mime_type: image.mimeType,
              data: image.base64,
            },
          }
        : {
            inlineData: {
              mimeType: image.mimeType,
              data: image.base64,
            },
          },
    );
  }
  return parts;
}

function usageFromGemini(meta: GeminiUsageMetadata | undefined): TokenUsage | null {
  if (!meta) return null;
  const prompt = meta.promptTokenCount ?? 0;
  const completion =
    (meta.candidatesTokenCount ?? 0) + (meta.thoughtsTokenCount ?? 0);
  const total = meta.totalTokenCount ?? prompt + completion;
  if (total <= 0) return null;
  return {
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: total,
  };
}

export type GenerateJsonParams = {
  /** Instruction describing the task and the exact JSON shape to return. */
  prompt: string;
  /** Optional system-level instruction. */
  systemInstruction?: string;
  /** Optional image for vision tasks. */
  image?: ImageInput;
  temperature?: number;
  /** Override thinking depth; defaults to env/config (MEDIUM). */
  thinkingLevel?: GeminiThinkingLevel;
  signal?: AbortSignal;
  usageContext?: UsageContext;
};

/** Parse Gemini JSON text, salvaging fenced / prose-wrapped objects. */
export function parseGeminiJsonText(text: string): unknown {
  const stripped = stripCodeFences(text);
  try {
    return JSON.parse(stripped) as unknown;
  } catch {
    const salvaged = extractFirstJsonObjectLenient(stripped);
    if (salvaged.ok) return salvaged.value;
    throw new AiError("AI_BAD_OUTPUT", "Gemini did not return valid JSON");
  }
}

function withTimeout(
  external: AbortSignal | undefined,
  timeoutMs: number,
): { signal: AbortSignal; cancel: () => void } {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (external) {
    if (external.aborted) controller.abort();
    else external.addEventListener("abort", onAbort, { once: true });
  }
  return {
    signal: controller.signal,
    cancel: () => {
      clearTimeout(timer);
      if (external) external.removeEventListener("abort", onAbort);
    },
  };
}

/** True when a Gemini key and model are configured (fallback is possible). */
export function isGeminiConfigured(): boolean {
  try {
    getGeminiConfig();
    return true;
  } catch {
    return false;
  }
}

const TEXT_ATTEMPT_TIMEOUT_MS = 30_000;

/** Chat turns → Gemini contents: system turns become systemInstruction. */
export function toGeminiContents(messages: ChatTurn[]): {
  systemInstruction?: { parts: { text: string }[] };
  contents: { role: "user" | "model"; parts: { text: string }[] }[];
} {
  const system = messages
    .filter((m) => m.role === "system")
    .map((m) => m.content)
    .join("\n\n");
  const contents: { role: "user" | "model"; parts: { text: string }[] }[] = [];
  for (const m of messages) {
    if (m.role === "system") continue;
    const role = m.role === "assistant" ? "model" : "user";
    const last = contents[contents.length - 1];
    if (last && last.role === role) last.parts.push({ text: m.content });
    else contents.push({ role, parts: [{ text: m.content }] });
  }
  if (contents.length === 0 || contents[0].role !== "user") {
    contents.unshift({ role: "user", parts: [{ text: "." }] });
  }
  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
  };
}

export type GenerateTextParams = {
  messages: ChatTurn[];
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
  usageContext?: UsageContext;
};

/**
 * K-030: plain-text chat completion, used as the fallback when DeepSeek fails
 * before it produced any output.
 */
export async function generateGeminiText(
  params: GenerateTextParams,
): Promise<{ content: string; usage: TokenUsage | null }> {
  const config = getGeminiConfig();
  const generationConfig = buildGeminiGenerationConfig(config.model, {
    temperature: params.temperature ?? 0.7,
    thinkingLevel: "LOW",
    // Thinking tokens share this budget; leave headroom above the reply.
    maxOutputTokens: (params.maxTokens ?? 1024) + 1024,
  });
  delete generationConfig.responseMimeType;
  const url =
    `${GEMINI_BASE_URL}/models/${encodeURIComponent(config.model)}:generateContent`;
  const body = JSON.stringify({ ...toGeminiContents(params.messages), generationConfig });

  let json: GeminiResponse;
  try {
    json = await resilient(
      "gemini",
      async () => {
        const { signal, cancel } = withTimeout(params.signal, TEXT_ATTEMPT_TIMEOUT_MS);
        try {
          const res = await fetch(url, {
            method: "POST",
            headers: { "Content-Type": "application/json", "x-goog-api-key": config.apiKey },
            body,
            signal,
          });
          if (!res.ok) throw new UpstreamHttpError(res.status, undefined, "gemini");
          return (await res.json()) as GeminiResponse;
        } finally {
          cancel();
        }
      },
      { retries: 1, signal: params.signal },
    );
  } catch (error) {
    throw error instanceof AiError
      ? error
      : error instanceof DOMException && error.name === "AbortError"
        ? new AiError("AI_TIMEOUT", "Gemini request timed out")
        : new AiError("AI_UPSTREAM", "Gemini request failed");
  }

  const text = extractGeminiAnswerText(json.candidates?.[0]?.content?.parts);
  const usage = usageFromGemini(json.usageMetadata);
  if (params.usageContext) {
    recordAiUsage({ provider: "gemini", context: params.usageContext, usage });
  }
  if (!text) throw new AiError("AI_BAD_OUTPUT", "Gemini returned empty content");
  return { content: text, usage };
}

/** Strips ```json fences the model may add despite JSON mime requests. */
function stripCodeFences(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();
  }
  return trimmed;
}

/**
 * Calls Gemini and returns the parsed JSON object as `unknown`.
 * The caller MUST validate the result with a Zod schema.
 */
export async function generateGeminiJson(
  params: GenerateJsonParams,
): Promise<unknown> {
  const config = getGeminiConfig();
  const { signal, cancel } = withTimeout(params.signal, DEFAULT_TIMEOUT_MS);

  const generationConfig = buildGeminiGenerationConfig(config.model, {
    temperature: params.temperature,
    thinkingLevel: params.thinkingLevel ?? config.thinkingLevel,
  });
  const url =
    `${GEMINI_BASE_URL}/models/${encodeURIComponent(config.model)}:generateContent`;

  const buildBody = (casing: GeminiImagePartCasing): Record<string, unknown> => {
    const payload: Record<string, unknown> = {
      contents: [
        {
          role: "user",
          parts: buildGeminiUserParts(params.prompt, params.image, casing),
        },
      ],
      generationConfig,
    };
    if (params.systemInstruction) {
      payload.systemInstruction = { parts: [{ text: params.systemInstruction }] };
    }
    return payload;
  };

  const postOnce = async (casing: GeminiImagePartCasing): Promise<Response> =>
    resilient(
      "gemini",
      async () => {
        const res = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": config.apiKey,
          },
          body: JSON.stringify(buildBody(casing)),
          signal,
        });
        if (!res.ok && classifyStatus(res.status).retryable) {
          throw new UpstreamHttpError(res.status, undefined, "gemini");
        }
        return res;
      },
      { retries: 2, signal: params.signal },
    );

  let response: Response;
  try {
    response = await postOnce("camel");
  } catch (error) {
    cancel();
    throw error instanceof AiError
      ? error
      : error instanceof DOMException && error.name === "AbortError"
        ? new AiError("AI_TIMEOUT", "Gemini request timed out")
        : error instanceof UpstreamHttpError
          ? new AiError("AI_UPSTREAM", error.message)
          : new AiError("AI_UPSTREAM", "Gemini request failed");
  }

  try {
    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      if (params.image && isGeminiUnknownImageFieldError(response.status, errBody)) {
        geminiLogger.warn("[gemini] retrying vision parts with protobuf field names", {
          status: response.status,
          model: config.model,
          body: errBody.slice(0, 200),
        });
        try {
          response = await postOnce("proto");
        } catch (error) {
          throw error instanceof AiError
            ? error
            : error instanceof UpstreamHttpError
              ? new AiError("AI_UPSTREAM", error.message)
              : new AiError("AI_UPSTREAM", "Gemini request failed");
        }
      } else {
        geminiLogger.error("[gemini] http error", {
          status: response.status,
          model: config.model,
          body: errBody.slice(0, 400),
        });
        throw new AiError(
          "AI_UPSTREAM",
          `Gemini request failed with status ${response.status}`,
        );
      }
    }

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      geminiLogger.error("[gemini] http error", {
        status: response.status,
        model: config.model,
        body: errBody.slice(0, 400),
      });
      throw new AiError(
        "AI_UPSTREAM",
        `Gemini request failed with status ${response.status}`,
      );
    }

    const json = (await response.json()) as GeminiResponse;

    if (json.promptFeedback?.blockReason) {
      geminiLogger.error("[gemini] request blocked", {
        blockReason: json.promptFeedback.blockReason,
      });
      throw new AiError(
        "AI_BAD_OUTPUT",
        `Gemini blocked the request: ${json.promptFeedback.blockReason}`,
      );
    }

    const candidate = json.candidates?.[0];
    const text = extractGeminiAnswerText(candidate?.content?.parts);

    if (!text) {
      geminiLogger.error("[gemini] empty content", {
        finishReason: candidate?.finishReason ?? null,
        thoughtsTokenCount: json.usageMetadata?.thoughtsTokenCount ?? null,
        response: JSON.stringify(json).slice(0, 600),
      });
      if (candidate?.finishReason === "MAX_TOKENS") {
        throw new AiError(
          "AI_UPSTREAM",
          "Gemini exhausted the output budget before returning vision JSON",
        );
      }
      throw new AiError("AI_BAD_OUTPUT", "Gemini returned empty content");
    }

    try {
      return parseGeminiJsonText(text);
    } catch (error) {
      geminiLogger.error("[gemini] invalid JSON", {
        finishReason: candidate?.finishReason ?? null,
        text: text.slice(0, 600),
      });
      throw error instanceof AiError
        ? error
        : new AiError("AI_BAD_OUTPUT", "Gemini did not return valid JSON");
    } finally {
      if (params.usageContext) {
        const usage = usageFromGemini(json.usageMetadata);
        recordAiUsage({
          provider: "gemini",
          context: params.usageContext,
          usage,
          estimatedTotalTokens: usage
            ? undefined
            : geminiEstimatedUsage(
                params.prompt.length + (params.systemInstruction?.length ?? 0),
                Boolean(params.image),
              ).total_tokens,
          metadata:
            json.usageMetadata?.thoughtsTokenCount != null
              ? { thoughtsTokenCount: json.usageMetadata.thoughtsTokenCount }
              : undefined,
        });
      }
    }
  } finally {
    cancel();
  }
}
