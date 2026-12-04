import { getDeepSeekConfig } from "@/lib/ai/env";
import { AiError } from "@/lib/ai/errors";
import { resilient, UpstreamHttpError } from "@/lib/resilience";
import type { ChatTurn, StreamEvent, TokenUsage } from "@/lib/ai/types";
import type { UsageContext } from "@/lib/ai/usage-ledger";
import { recordAiUsage } from "@/lib/ai/usage-ledger";

/**
 * DeepSeek client (OpenAI-compatible Chat Completions).
 *
 * Role in the hybrid engine: ALL logic, reasoning, economic analysis and
 * persona-based text synthesis (Markdown, human-friendly, motivating).
 *
 * Context caching: DeepSeek automatic prefix cache (64-token chunks). The
 * KAIOS compiler keeps a coach+locale-stable system prefix so warm hits cover
 * ≥80% of input tokens. No client-side cache key is required.
 */

/**
 * K-030: hard ceilings. A 60 s timeout per attempt with two retries let one
 * chat turn hold a request for ~4 minutes, and nothing bounded the turn as a
 * whole. Every phase now has its own deadline.
 */
export type DeepSeekLimits = {
  /** Non-streaming: one attempt. */
  completeAttemptMs: number;
  /** Non-streaming: all attempts together. */
  completeTotalMs: number;
  /** Streaming: one attempt, until response headers. */
  streamConnectAttemptMs: number;
  /** Streaming: all attempts together, until the response starts. */
  streamConnectTotalMs: number;
  /** Streaming: longest silence between two chunks. */
  streamIdleMs: number;
  /** Streaming: the whole turn. */
  streamTotalMs: number;
};

export const DEFAULT_DEEPSEEK_LIMITS: DeepSeekLimits = {
  completeAttemptMs: 30_000,
  completeTotalMs: 60_000,
  streamConnectAttemptMs: 15_000,
  streamConnectTotalMs: 30_000,
  streamIdleMs: 30_000,
  streamTotalMs: 120_000,
};

let limits: DeepSeekLimits = DEFAULT_DEEPSEEK_LIMITS;

/** Test hook. */
export function __setDeepSeekLimits(next: Partial<DeepSeekLimits> | null): void {
  limits = next ? { ...DEFAULT_DEEPSEEK_LIMITS, ...next } : DEFAULT_DEEPSEEK_LIMITS;
}

function anySignal(signals: (AbortSignal | undefined)[]): AbortSignal | undefined {
  const live = signals.filter((s): s is AbortSignal => Boolean(s));
  if (live.length === 0) return undefined;
  if (live.length === 1) return live[0];
  return AbortSignal.any(live);
}

type DeepSeekChoiceDelta = {
  delta?: { content?: string | null };
  message?: { content?: string | null };
  finish_reason?: string | null;
};

type DeepSeekChunk = {
  choices?: DeepSeekChoiceDelta[];
  usage?: TokenUsage | null;
};

export type CompletionOptions = {
  temperature?: number;
  maxTokens?: number;
  signal?: AbortSignal;
  usageContext?: UsageContext;
};

function buildHeaders(apiKey: string): HeadersInit {
  return {
    "Content-Type": "application/json",
    Authorization: `Bearer ${apiKey}`,
  };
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

/** Maps a per-attempt failure to the right error, honoring caller aborts. */
function toAiError(error: unknown, externalSignal?: AbortSignal): AiError {
  if (error instanceof AiError) return error;
  if (error instanceof UpstreamHttpError) {
    if (error.status === 401 || error.status === 403) {
      return new AiError(
        "AI_CONFIG",
        "DeepSeek API key is missing or invalid",
        { status: error.status },
      );
    }
    return new AiError("AI_UPSTREAM", error.message);
  }
  if (error instanceof DOMException && error.name === "AbortError") {
    // A caller-initiated abort must NOT be retried; a per-attempt timeout may.
    return new AiError("AI_TIMEOUT", "DeepSeek request timed out");
  }
  void externalSignal;
  return new AiError("AI_UPSTREAM", "DeepSeek request failed");
}

/**
 * Non-streaming completion. Used for synthesis steps where we need the full
 * text before persisting (e.g. image-pipeline summary, memory condensation).
 *
 * Self-healing: each attempt gets a fresh timeout; transient timeouts and
 * retryable upstream statuses (502/503/504…) are retried with backoff and feed
 * the "deepseek" circuit breaker.
 */
export async function createChatCompletion(
  messages: ChatTurn[],
  options: CompletionOptions = {},
): Promise<{ content: string; usage: TokenUsage | null }> {
  const config = getDeepSeekConfig();
  // K-030: one deadline for all attempts; the caller's own signal stays
  // separate so a user abort is not counted as a provider failure.
  const total = AbortSignal.timeout(limits.completeTotalMs);

  return resilient(
    "deepseek",
    async () => {
      const { signal, cancel } = withTimeout(
        anySignal([options.signal, total]),
        limits.completeAttemptMs,
      );
      try {
        const response = await fetch(`${config.baseUrl}/chat/completions`, {
          method: "POST",
          headers: buildHeaders(config.apiKey),
          body: JSON.stringify({
            model: config.model,
            messages,
            stream: false,
            temperature: options.temperature ?? 0.7,
            ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
          }),
          signal,
        });

        if (!response.ok) {
          // Let the taxonomy decide retryability from the status: 5xx/429 retry
          // and trip the breaker; 4xx propagate as a non-retryable failure.
          throw new UpstreamHttpError(
            response.status,
            `DeepSeek request failed with status ${response.status}`,
            "deepseek",
          );
        }

        const json = (await response.json()) as DeepSeekChunk;
        const content = json.choices?.[0]?.message?.content ?? "";
        if (!content) {
          throw new AiError("AI_BAD_OUTPUT", "DeepSeek returned empty content");
        }
        if (options.usageContext) {
          recordAiUsage({
            provider: "deepseek",
            context: options.usageContext,
            usage: json.usage ?? null,
          });
        }
        return { content, usage: json.usage ?? null };
      } finally {
        // Errors propagate raw so retry/circuit can classify them; the outer
        // `.catch` normalizes whatever survives into an AiError.
        cancel();
      }
    },
    { retries: 2, signal: options.signal },
  ).catch((error) => {
    throw toAiError(error, options.signal);
  });
}

/**
 * Streaming completion. Yields incremental `delta` events and a final `done`
 * event carrying token usage (when `stream_options.include_usage` is honored).
 */
export async function* streamChatCompletion(
  messages: ChatTurn[],
  options: CompletionOptions = {},
): AsyncGenerator<StreamEvent> {
  const config = getDeepSeekConfig();

  // K-030: the turn has its own controller. It aborts on the caller's signal,
  // on the whole-turn cap, on the connect deadline (until the response
  // starts) and when the stream goes silent for too long.
  const turn = new AbortController();
  const abortTurn = () => turn.abort();
  if (options.signal?.aborted) turn.abort();
  else options.signal?.addEventListener("abort", abortTurn, { once: true });
  const totalTimer = setTimeout(abortTurn, limits.streamTotalMs);
  const connectTimer = setTimeout(abortTurn, limits.streamConnectTotalMs);
  let idleTimer: ReturnType<typeof setTimeout> | undefined;
  const armIdle = () => {
    if (idleTimer) clearTimeout(idleTimer);
    idleTimer = setTimeout(abortTurn, limits.streamIdleMs);
  };
  const cancel = () => {
    clearTimeout(totalTimer);
    clearTimeout(connectTimer);
    if (idleTimer) clearTimeout(idleTimer);
    options.signal?.removeEventListener("abort", abortTurn);
  };

  // Connect phase is retryable: a transient 5xx/timeout before the first byte
  // is retried with backoff and feeds the "deepseek" breaker. Once the body is
  // streaming we no longer retry (partial output cannot be replayed).
  let response: Response;
  try {
    response = await resilient(
      "deepseek",
      async () => {
        // Per-attempt connect timeout that does NOT cut the body once it flows.
        const attempt = new AbortController();
        const onTurnAbort = () => attempt.abort();
        if (turn.signal.aborted) attempt.abort();
        else turn.signal.addEventListener("abort", onTurnAbort, { once: true });
        const attemptTimer = setTimeout(() => attempt.abort(), limits.streamConnectAttemptMs);
        const signal = attempt.signal;
        try {
          const res = await fetch(`${config.baseUrl}/chat/completions`, {
            method: "POST",
            headers: buildHeaders(config.apiKey),
            body: JSON.stringify({
              model: config.model,
              messages,
              stream: true,
              stream_options: { include_usage: true },
              temperature: options.temperature ?? 0.7,
              ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
            }),
            signal,
          });
          if (!res.ok || !res.body) {
            throw new UpstreamHttpError(
              res.status,
              `DeepSeek stream failed with status ${res.status}`,
              "deepseek",
            );
          }
          return res;
        } catch (error) {
          turn.signal.removeEventListener("abort", onTurnAbort);
          throw error;
        } finally {
          clearTimeout(attemptTimer);
        }
      },
      { retries: 2, signal: options.signal },
    );
  } catch (error) {
    cancel();
    throw error instanceof AiError
      ? error
      : error instanceof DOMException && error.name === "AbortError"
        ? new AiError("AI_TIMEOUT", "DeepSeek request timed out")
        : error instanceof UpstreamHttpError
          ? new AiError("AI_UPSTREAM", error.message)
          : new AiError("AI_UPSTREAM", "DeepSeek request failed");
  }

  clearTimeout(connectTimer);
  armIdle();
  const body = response.body;
  if (!body) {
    cancel();
    throw new AiError("AI_UPSTREAM", "DeepSeek stream had no body");
  }
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let usage: TokenUsage | null = null;
  let finishReason: string | null = null;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      armIdle();

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";

      for (const rawLine of lines) {
        const line = rawLine.trim();
        if (!line || !line.startsWith("data:")) continue;

        const payload = line.slice(5).trim();
        if (payload === "[DONE]") continue;

        let chunk: DeepSeekChunk;
        try {
          chunk = JSON.parse(payload) as DeepSeekChunk;
        } catch {
          continue; // skip malformed/partial SSE frames
        }

        const choice = chunk.choices?.[0];
        const delta = choice?.delta?.content;
        if (delta) {
          yield { type: "delta", content: delta };
        }
        if (choice?.finish_reason) {
          finishReason = choice.finish_reason;
        }
        if (chunk.usage) {
          usage = chunk.usage;
        }
      }
    }
    yield { type: "done", usage, finishReason };
    if (options.usageContext && usage) {
      recordAiUsage({
        provider: "deepseek",
        context: options.usageContext,
        usage,
      });
    }
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") {
      throw new AiError("AI_TIMEOUT", "DeepSeek stream timed out");
    }
    throw new AiError("AI_UPSTREAM", "DeepSeek stream interrupted");
  } finally {
    cancel();
    reader.releaseLock();
  }
}
