import Anthropic from "@anthropic-ai/sdk";
import { TOKEN_BUDGET } from "@/lib/ai/budget";
import { getClaudeConfig } from "@/lib/ai/env";
import { AiError } from "@/lib/ai/errors";
import { parseModelJsonText } from "@/lib/ai/extract-json";
import type { ClaudeEffort } from "@/lib/ai/models";
import type { ChatTurn, ImageInput, StreamEvent, TokenUsage } from "@/lib/ai/types";
import { recordAiUsage, type UsageContext } from "@/lib/ai/usage-ledger";
import { logger } from "@/lib/logger";
import { resilient, UpstreamHttpError } from "@/lib/resilience";

/**
 * Claude client (Anthropic Messages API): coach chat, photo reading and every
 * other text job.
 *
 * - Sampling parameters are never sent: this model family rejects them.
 * - Thinking stays on and its depth is set with `effort`. Thinking tokens count
 *   toward `max_tokens`, so each request gets headroom above the reply.
 * - The first system turn is identical for a coach + locale, so it carries the
 *   cache breakpoint. A second breakpoint can end the chat history. Per-turn
 *   system text goes after the user's message, so neither cache is broken.
 * - The SDK's own retries are off; `resilient` retries and feeds the breaker.
 */

const PROVIDER = "anthropic" as const;

/** Room for thinking on top of the visible reply. */
const THINKING_HEADROOM_TOKENS = 2048;
/**
 * Room for thinking on a JSON turn (weekly plan, meal plan). Measured on
 * Haiku 5.5: a plan thinks 9-14 s, and with 2048 every plan was cut off
 * mid-list and some came back empty. Only tokens really used are billed.
 */
export const STRUCTURED_THINKING_TOKENS = 8192;
const DEFAULT_REPLY_TOKENS = 1024;

/** K-030: every phase of a turn has its own deadline. */
export type ClaudeLimits = {
  /** Non-streaming: one attempt. */
  completeAttemptMs: number;
  /** Photo reading: one attempt (it thinks longer). */
  visionAttemptMs: number;
  /** Non-streaming: all attempts together. */
  completeTotalMs: number;
  /** Streaming: one attempt, until response headers. */
  streamConnectAttemptMs: number;
  /** Streaming: all attempts together, until the response starts. */
  streamConnectTotalMs: number;
  /** Streaming: longest silence between two events. */
  streamIdleMs: number;
  /** Streaming: the whole turn. */
  streamTotalMs: number;
};

export const DEFAULT_CLAUDE_LIMITS: ClaudeLimits = {
  completeAttemptMs: 30_000,
  visionAttemptMs: 45_000,
  completeTotalMs: 60_000,
  streamConnectAttemptMs: 15_000,
  streamConnectTotalMs: 30_000,
  streamIdleMs: 30_000,
  streamTotalMs: 120_000,
};

let limits: ClaudeLimits = DEFAULT_CLAUDE_LIMITS;

/** Test hook. */
export function __setClaudeLimits(next: Partial<ClaudeLimits> | null): void {
  limits = next ? { ...DEFAULT_CLAUDE_LIMITS, ...next } : DEFAULT_CLAUDE_LIMITS;
}

export type CompletionOptions = {
  /** Used by the Gemini fallback only; Claude does not take it. */
  temperature?: number;
  /** Ceiling for the visible reply. */
  maxTokens?: number;
  /** Room for thinking above the reply; the default fits a chat message. */
  thinkingTokens?: number;
  signal?: AbortSignal;
  usageContext?: UsageContext;
};

function createClient(apiKey: string): Anthropic {
  return new Anthropic({ apiKey, authToken: null, maxRetries: 0 });
}

/** Per-reply effort on a system message (beta, Claude Haiku 5.5 and later). */
export const MID_CONVERSATION_EFFORT_BETA = "mid-conversation-output-config-2026-07-01";

/**
 * A system message inside `messages`. The SDK's stable type has no
 * `output_config`; the field is sent only with MID_CONVERSATION_EFFORT_BETA.
 */
type TurnSystemMessage = {
  role: "system";
  content: Anthropic.TextBlockParam[];
  output_config?: { effort: ClaudeEffort };
};

/**
 * Chat turns → Messages API shape.
 *
 * - System turns before the conversation go to top-level `system`; the first
 *   of them is the cached prefix (same for a coach + locale).
 * - System turns right after the user's message stay in `messages` as
 *   mid-conversation system messages, after the cached history, so per-turn
 *   state never invalidates it. Any other system turn joins `system`.
 * - A turn with `cacheBreakpoint` ends a cache entry: the memory block (a
 *   leading system turn) or the history (the last history turn).
 */
export function toClaudeRequest(messages: ChatTurn[]): {
  system?: Anthropic.TextBlockParam[];
  messages: Anthropic.MessageParam[];
  usesTurnEffort: boolean;
} {
  const system: Anthropic.TextBlockParam[] = [];
  const turns: (Anthropic.MessageParam | TurnSystemMessage)[] = [];
  let usesTurnEffort = false;

  messages.forEach((turn, index) => {
    const { role, content } = turn;
    const text = content.trim() ? content : "";
    if (role === "system") {
      const previous = turns[turns.length - 1];
      const next = messages.slice(index + 1).find((t) => t.role !== "system");
      const afterUser =
        previous?.role === "user" ||
        (previous?.role === "system" && turns[turns.length - 2]?.role === "user");
      const inConversation = turns.length > 0 && afterUser && (!next || next.role === "assistant");
      if (!inConversation) {
        // The API rejects empty text blocks. A breakpoint here ends its own
        // cache entry (the per-user memory block after the coach prefix).
        if (text) {
          system.push(
            turn.cacheBreakpoint
              ? { type: "text", text, cache_control: { type: "ephemeral" } }
              : { type: "text", text },
          );
        }
        return;
      }
      // Consecutive system turns become one message: it must follow the user's.
      const target: TurnSystemMessage =
        previous?.role === "system"
          ? (previous as TurnSystemMessage)
          : (turns[turns.push({ role: "system", content: [] }) - 1] as TurnSystemMessage);
      if (text) target.content.push({ type: "text", text });
      if (turn.effort) {
        target.output_config = { effort: turn.effort };
        usesTurnEffort = true;
      }
      return;
    }
    if (!text) return;
    turns.push(
      turn.cacheBreakpoint
        ? { role, content: [{ type: "text", text, cache_control: { type: "ephemeral" } }] }
        : { role, content: text },
    );
  });

  // A system message with no text and no effort says nothing; the API rejects it.
  const kept = turns.filter(
    (t) => t.role !== "system" || t.content.length > 0 || (t as TurnSystemMessage).output_config,
  );
  const [prefix] = system;
  if (prefix) prefix.cache_control = { type: "ephemeral" };
  // Trimmed history can start with a coach reply; the first turn must be the user's.
  if (kept[0]?.role !== "user") kept.unshift({ role: "user", content: "." });
  return {
    ...(system.length > 0 ? { system } : {}),
    messages: kept as Anthropic.MessageParam[],
    usesTurnEffort,
  };
}

/** Request options that a turn-effort message needs. */
function betaHeaders(usesTurnEffort: boolean): { headers?: Record<string, string> } {
  return usesTurnEffort ? { headers: { "anthropic-beta": MID_CONVERSATION_EFFORT_BETA } } : {};
}

function buildTextParams(
  model: string,
  effort: ClaudeEffort,
  messages: ChatTurn[],
  maxTokens: number | undefined,
  thinkingTokens: number | undefined,
) {
  const { usesTurnEffort, ...request } = toClaudeRequest(messages);
  return {
    params: {
      model,
      max_tokens: (maxTokens ?? DEFAULT_REPLY_TOKENS) + (thinkingTokens ?? THINKING_HEADROOM_TOKENS),
      thinking: { type: "adaptive" as const },
      output_config: { effort },
      ...request,
    },
    requestOptions: betaHeaders(usesTurnEffort),
  };
}

type ClaudeUsage = {
  input_tokens?: number | null;
  output_tokens?: number | null;
  cache_read_input_tokens?: number | null;
  cache_creation_input_tokens?: number | null;
};

/** Claude reports cached input apart from `input_tokens`; our ledger wants the sum. */
export function usageFromClaude(usage: ClaudeUsage | null | undefined): TokenUsage | null {
  if (!usage) return null;
  const cacheRead = usage.cache_read_input_tokens ?? 0;
  const cacheWrite = usage.cache_creation_input_tokens ?? 0;
  const prompt = (usage.input_tokens ?? 0) + cacheRead + cacheWrite;
  const completion = usage.output_tokens ?? 0;
  if (prompt + completion <= 0) return null;
  return {
    provider: PROVIDER,
    prompt_tokens: prompt,
    completion_tokens: completion,
    total_tokens: prompt + completion,
    prompt_cache_hit_tokens: cacheRead,
    prompt_cache_write_tokens: cacheWrite,
  };
}

function visibleText(content: Anthropic.ContentBlock[]): string {
  return content
    .map((block) => (block.type === "text" ? block.text : ""))
    .join("")
    .trim();
}

/** The rest of the app knows a reply that hit its ceiling as "length". */
function toFinishReason(stopReason: string | null): string | null {
  if (stopReason === "max_tokens") return "length";
  return stopReason === "end_turn" ? "stop" : stopReason;
}

const isAbort = (error: unknown) =>
  error instanceof Anthropic.APIUserAbortError ||
  error instanceof Anthropic.APIConnectionTimeoutError ||
  (error instanceof Error && error.name === "AbortError");

/** SDK errors → what the retry and breaker layer can classify. */
function toRetryable(error: unknown): unknown {
  if (error instanceof AiError || error instanceof UpstreamHttpError) return error;
  if (isAbort(error)) return new DOMException("Claude request aborted", "AbortError");
  if (error instanceof Anthropic.APIError && typeof error.status === "number") {
    logger.warn("[claude] http error", { status: error.status, type: error.type });
    return new UpstreamHttpError(
      error.status,
      `Claude request failed with status ${error.status}`,
      PROVIDER,
    );
  }
  // Not an HTTP answer (network, bad base URL, invalid header value…): log
  // what it was, with any key masked, so the cause is visible.
  logger.warn("[claude] request error", {
    name: error instanceof Error ? error.name : typeof error,
    message: maskSecrets(error instanceof Error ? error.message : String(error)).slice(0, 300),
  });
  return new AiError("AI_UPSTREAM", "Claude request failed");
}

/** Error text can echo a header value: never let an API key reach the logs. */
function maskSecrets(text: string): string {
  return text.replace(/sk-ant-[A-Za-z0-9_-]+/g, "sk-ant-***").replace(/sk-[A-Za-z0-9_-]{20,}/g, "sk-***");
}

function toAiError(error: unknown): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof UpstreamHttpError) {
    return error.status === 401 || error.status === 403
      ? new AiError("AI_CONFIG", "Claude API key is missing or invalid", { status: error.status })
      : new AiError("AI_UPSTREAM", error.message);
  }
  if (isAbort(error)) return new AiError("AI_TIMEOUT", "Claude request timed out");
  return new AiError("AI_UPSTREAM", "Claude request failed");
}

/** A safety decline. It is an answer, not an outage: no retry, no other provider. */
function refusalError(category: string | null | undefined): AiError {
  logger.warn("[claude] request declined", { category: category ?? null });
  return new AiError("AI_BAD_OUTPUT", "Claude declined the request", { refusal: true });
}

export function isRefusal(error: unknown): boolean {
  return (
    error instanceof AiError &&
    (error.details as { refusal?: boolean } | undefined)?.refusal === true
  );
}

type NonStreamingParams = Anthropic.MessageCreateParamsNonStreaming;

async function createMessage(
  params: NonStreamingParams,
  apiKey: string,
  signal: AbortSignal | undefined,
  usageContext: UsageContext | undefined,
  attemptMs: number,
  requestOptions: { headers?: Record<string, string> } = {},
): Promise<{ text: string; stopReason: string | null; usage: TokenUsage | null }> {
  const client = createClient(apiKey);
  const total = AbortSignal.timeout(limits.completeTotalMs);
  let message: Anthropic.Message;
  try {
    message = await resilient(
      PROVIDER,
      async () => {
        const attempt = AbortSignal.timeout(attemptMs);
        try {
          return await client.messages.create(params, {
            ...requestOptions,
            signal: AbortSignal.any([attempt, total, ...(signal ? [signal] : [])]),
          });
        } catch (error) {
          throw toRetryable(error);
        }
      },
      { retries: 2, signal },
    );
  } catch (error) {
    throw toAiError(error);
  }
  const usage = usageFromClaude(message.usage);
  if (usageContext) recordAiUsage({ provider: PROVIDER, context: usageContext, usage });
  if (message.stop_reason === "refusal") throw refusalError(message.stop_details?.category);
  return { text: visibleText(message.content), stopReason: message.stop_reason, usage };
}

/** Full reply in one piece: summaries, rewrites, council turns. */
export async function createChatCompletion(
  messages: ChatTurn[],
  options: CompletionOptions = {},
): Promise<{ content: string; usage: TokenUsage | null }> {
  const config = getClaudeConfig();
  const { params, requestOptions } = buildTextParams(
    config.model,
    config.chatEffort,
    messages,
    options.maxTokens,
    options.thinkingTokens,
  );
  const { text, usage } = await createMessage(
    params,
    config.apiKey,
    options.signal,
    options.usageContext,
    limits.completeAttemptMs,
    requestOptions,
  );
  if (!text) throw new AiError("AI_UPSTREAM", "Claude returned empty content");
  return { content: text, usage };
}

/** Streamed reply: `delta` events, then one `done` with the token usage. */
export async function* streamChatCompletion(
  messages: ChatTurn[],
  options: CompletionOptions = {},
): AsyncGenerator<StreamEvent> {
  const config = getClaudeConfig();
  const client = createClient(config.apiKey);

  // One controller for the turn: caller abort, whole-turn cap, connect
  // deadline (until the response starts) and silence between events.
  const turn = new AbortController();
  const abortTurn = () => turn.abort();
  if (options.signal?.aborted) turn.abort();
  else options.signal?.addEventListener("abort", abortTurn, { once: true });
  const totalTimer = setTimeout(abortTurn, limits.streamTotalMs);
  const connectTimer = setTimeout(abortTurn, limits.streamConnectTotalMs);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const armIdle = () => {
    clearTimeout(idleTimer);
    idleTimer = setTimeout(abortTurn, limits.streamIdleMs);
  };

  let hasText = false;
  let stopReason: string | null = null;
  let refusalCategory: string | null | undefined;
  const raw: ClaudeUsage = {};

  const { params, requestOptions } = buildTextParams(
    config.model,
    config.chatEffort,
    messages,
    options.maxTokens,
    options.thinkingTokens,
  );

  try {
    // Only connecting is retried: partial output cannot be replayed.
    const stream = await resilient(
      PROVIDER,
      async () => {
        const attempt = new AbortController();
        const attemptTimer = setTimeout(() => attempt.abort(), limits.streamConnectAttemptMs);
        try {
          return await client.messages.create(
            { ...params, stream: true },
            { ...requestOptions, signal: AbortSignal.any([attempt.signal, turn.signal]) },
          );
        } catch (error) {
          throw toRetryable(error);
        } finally {
          clearTimeout(attemptTimer);
        }
      },
      { retries: 2, signal: options.signal },
    );
    clearTimeout(connectTimer);
    armIdle();

    for await (const event of stream) {
      armIdle();
      if (event.type === "message_start") {
        Object.assign(raw, event.message.usage);
      } else if (event.type === "content_block_delta") {
        if (event.delta.type === "text_delta" && event.delta.text) {
          hasText = true;
          yield { type: "delta", content: event.delta.text };
        }
      } else if (event.type === "message_delta") {
        raw.output_tokens = event.usage.output_tokens;
        stopReason = event.delta.stop_reason;
        refusalCategory = event.delta.stop_details?.category;
      }
    }
    // The SDK ends the loop quietly when its signal aborts.
    if (turn.signal.aborted) throw new AiError("AI_TIMEOUT", "Claude stream timed out");
    if (!stopReason) throw new AiError("AI_UPSTREAM", "Claude stream interrupted");
  } catch (error) {
    throw toAiError(toRetryable(error));
  } finally {
    clearTimeout(totalTimer);
    clearTimeout(connectTimer);
    clearTimeout(idleTimer);
    options.signal?.removeEventListener("abort", abortTurn);
  }

  const usage = usageFromClaude(raw);
  if (options.usageContext && usage) {
    recordAiUsage({ provider: PROVIDER, context: options.usageContext, usage });
  }
  if (stopReason === "refusal") throw refusalError(refusalCategory);
  // Thinking used up the whole budget: nothing was shown, so another try is safe.
  if (!hasText) throw new AiError("AI_UPSTREAM", "Claude returned empty content");
  yield { type: "done", usage, finishReason: toFinishReason(stopReason) };
}

export type ClaudeJsonParams = {
  /** The task and the exact JSON shape to return. */
  prompt: string;
  image?: ImageInput;
  effort?: ClaudeEffort;
  signal?: AbortSignal;
  usageContext?: UsageContext;
};

/** Photo reading. Returns parsed JSON; the caller MUST validate it with Zod. */
export async function generateClaudeJson(params: ClaudeJsonParams): Promise<unknown> {
  const config = getClaudeConfig();
  const content: Anthropic.ContentBlockParam[] = [];
  if (params.image) {
    content.push({
      type: "image",
      source: {
        type: "base64",
        media_type: params.image.mimeType,
        data: params.image.base64,
      },
    });
  }
  content.push({ type: "text", text: params.prompt });

  const { text, stopReason } = await createMessage(
    {
      model: config.model,
      max_tokens: TOKEN_BUDGET.visionJson,
      thinking: { type: "adaptive" },
      output_config: { effort: params.effort ?? config.visionEffort },
      messages: [{ role: "user", content }],
    },
    config.apiKey,
    params.signal,
    params.usageContext,
    limits.visionAttemptMs,
  );
  try {
    return parseModelJsonText(text);
  } catch (error) {
    logger.error("[claude] invalid JSON", { stopReason, length: text.length });
    throw error;
  }
}
