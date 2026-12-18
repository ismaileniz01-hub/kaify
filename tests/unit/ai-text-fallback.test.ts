/**
 * K-030: one text provider without an overall deadline could hold or lose a
 * turn. So:
 *  - every Claude phase has a deadline, so a hung provider ends the turn;
 *  - a Claude failure before any output is answered by Gemini instead.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/ai/usage-ledger", () => ({
  recordAiUsage: vi.fn(),
  geminiEstimatedUsage: () => ({ total_tokens: 0 }),
}));

import { ModelRouter } from "@/lib/ai/model-router";
import { __setClaudeLimits as setLimits } from "@/lib/ai/claude.client";
import { AiError } from "@/lib/ai/errors";
import { __resetAllCircuits, __setCircuitSharedStore } from "@/lib/resilience/circuit";
import type { StreamEvent } from "@/lib/ai/types";

type Init = { signal?: AbortSignal; body?: string };

/** A request that never answers; only its abort signal ends it (like fetch). */
const hang = (init?: Init) =>
  new Promise<Response>((_resolve, reject) => {
    if (init?.signal?.aborted) {
      reject(new DOMException("This operation was aborted", "AbortError"));
      return;
    }
    init?.signal?.addEventListener("abort", () =>
      reject(new DOMException("This operation was aborted", "AbortError")),
    );
  });

const geminiReply = (text: string) =>
  new Response(
    JSON.stringify({
      candidates: [{ content: { parts: [{ text }] }, finishReason: "STOP" }],
      usageMetadata: { promptTokenCount: 10, candidatesTokenCount: 5, totalTokenCount: 15 },
    }),
    { status: 200 },
  );

const messages = [
  { role: "system" as const, content: "You are a coach." },
  { role: "user" as const, content: "How many sets?" },
];

async function collect(gen: AsyncGenerator<StreamEvent>): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const e of gen) out.push(e);
  return out;
}

let geminiBodies: unknown[];

beforeEach(() => {
  __resetAllCircuits();
  __setCircuitSharedStore(null);
  geminiBodies = [];
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key");
  vi.stubEnv("GEMINI_API_KEY", "gm-test-key");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  setLimits({
    completeAttemptMs: 100,
    completeTotalMs: 250,
    streamConnectAttemptMs: 100,
    streamConnectTotalMs: 250,
    streamIdleMs: 150,
    streamTotalMs: 600,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  setLimits(null);
  __resetAllCircuits();
});

function stubProviders(claude: (init?: Init) => Promise<Response>) {
  vi.stubGlobal("fetch", async (url: string | URL, init?: Init) => {
    if (String(url).includes("generativelanguage.googleapis.com")) {
      geminiBodies.push(JSON.parse(init?.body ?? "{}"));
      return geminiReply("Do 3 sets of 8.");
    }
    return claude(init);
  });
}

describe("K-030: bounded Claude turns with a Gemini fallback", () => {
  it("a Claude outage (503) is answered by Gemini on the streaming path", async () => {
    stubProviders(async () => new Response("unavailable", { status: 503 }));
    const events = await collect(ModelRouter.streamText(messages));
    expect(events.filter((e) => e.type === "delta").map((e) => (e as { content: string }).content).join("")).toBe(
      "Do 3 sets of 8.",
    );
    expect(events.at(-1)?.type).toBe("done");
    const body = geminiBodies[0] as { systemInstruction?: unknown; contents: { role: string }[] };
    expect(body.systemInstruction).toEqual({ parts: [{ text: "You are a coach." }] });
    expect(body.contents.map((c) => c.role)).toEqual(["user"]);
  });

  it("a hung Claude connection ends within its deadline and falls back", async () => {
    stubProviders(hang);
    const started = Date.now();
    const result = await Promise.race([
      collect(ModelRouter.streamText(messages)),
      new Promise<"hung">((r) => setTimeout(() => r("hung"), 3000)),
    ]);
    expect(result).not.toBe("hung");
    expect(Date.now() - started).toBeLessThan(2000);
    expect((result as StreamEvent[]).some((e) => e.type === "delta")).toBe(true);
  });

  it("a stream that goes silent after headers is cut by the idle deadline", async () => {
    // Headers arrive, then nothing more. No delta was produced → fallback.
    stubProviders(async (init) => {
      const body = new ReadableStream<Uint8Array>({
        start(controller) {
          init?.signal?.addEventListener("abort", () =>
            controller.error(new DOMException("This operation was aborted", "AbortError")),
          );
        },
      });
      return new Response(body, {
        status: 200,
        headers: { "content-type": "text/event-stream" },
      });
    });
    const result = await Promise.race([
      collect(ModelRouter.streamText(messages)),
      new Promise<"hung">((r) => setTimeout(() => r("hung"), 3000)),
    ]);
    expect(result).not.toBe("hung");
    expect(geminiBodies).toHaveLength(1);
  });

  it("the non-streaming path falls back too, within its total deadline", async () => {
    stubProviders(hang);
    const started = Date.now();
    const reply = await ModelRouter.completeText(messages);
    expect(reply.content).toBe("Do 3 sets of 8.");
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it("a caller abort does not fall back", async () => {
    stubProviders(hang);
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 30);
    await expect(ModelRouter.completeText(messages, { signal: ac.signal })).rejects.toBeInstanceOf(AiError);
    expect(geminiBodies).toHaveLength(0);
  });

  it("without a Gemini key the Claude error surfaces unchanged", async () => {
    // Three tries with random pauses: the short test deadline could end first.
    setLimits(null);
    vi.stubEnv("GEMINI_API_KEY", "");
    stubProviders(async () => new Response("unavailable", { status: 503 }));
    const err = await ModelRouter.completeText(messages).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(AiError);
    expect((err as AiError).code).toBe("AI_UPSTREAM");
    expect(geminiBodies).toHaveLength(0);
  });

  it("a missing Claude key falls back instead of stopping every coach", async () => {
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    stubProviders(hang);
    expect((await ModelRouter.completeText(messages)).content).toBe("Do 3 sets of 8.");
  });
});
