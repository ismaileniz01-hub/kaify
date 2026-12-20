/** The Claude client against recorded-shape API answers (no live calls). */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const recordAiUsage = vi.hoisted(() => vi.fn());
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));
vi.mock("@/lib/ai/usage-ledger", () => ({
  recordAiUsage,
  geminiEstimatedUsage: () => ({ total_tokens: 0 }),
}));

import {
  createChatCompletion,
  generateClaudeJson,
  streamChatCompletion,
  toClaudeRequest,
} from "@/lib/ai/claude.client";
import { ModelRouter } from "@/lib/ai/model-router";
import { __resetAllCircuits, __setCircuitSharedStore } from "@/lib/resilience/circuit";
import type { ChatTurn, StreamEvent } from "@/lib/ai/types";

type Body = Record<string, unknown> & { messages: { role: string; content: unknown }[] };
let sent: { url: string; headers: Headers; body: Body }[];
let answers: (() => Response)[];

const usage = {
  input_tokens: 100,
  cache_read_input_tokens: 4000,
  cache_creation_input_tokens: 50,
  output_tokens: 60,
};
const thinking = { type: "thinking", thinking: "", signature: "sig" };

const message = (content: unknown[], stop_reason = "end_turn", extra = {}) => () =>
  Response.json({
    id: "msg_1",
    type: "message",
    role: "assistant",
    model: "claude-haiku-5-5",
    content,
    stop_reason,
    stop_sequence: null,
    stop_details: null,
    usage,
    ...extra,
  });

const sse = (events: { type: string; [key: string]: unknown }[]) => () =>
  new Response(events.map((e) => `event: ${e.type}\ndata: ${JSON.stringify(e)}\n\n`).join(""), {
    headers: { "content-type": "text/event-stream" },
  });

const started = {
  type: "message_start",
  message: { id: "m", type: "message", role: "assistant", content: [], usage: { ...usage, output_tokens: 1 } },
};
const text = (value: string) => ({
  type: "content_block_delta",
  index: 1,
  delta: { type: "text_delta", text: value },
});
const ended = (stop_reason: string, stop_details: unknown = null) => [
  { type: "message_delta", delta: { stop_reason, stop_details }, usage: { output_tokens: 60 } },
  { type: "message_stop" },
];

const messages: ChatTurn[] = [
  { role: "system", content: "Stable coach rules." },
  { role: "system", content: "Today: 2 L water." },
  { role: "assistant", content: "How was training?" },
  { role: "system", content: "Answer as JSON." },
  { role: "user", content: "Good." },
];

async function collect(gen: AsyncGenerator<StreamEvent>): Promise<StreamEvent[]> {
  const out: StreamEvent[] = [];
  for await (const event of gen) out.push(event);
  return out;
}

beforeEach(() => {
  __resetAllCircuits();
  __setCircuitSharedStore(null);
  recordAiUsage.mockReset();
  sent = [];
  answers = [];
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-test-key");
  vi.stubEnv("GEMINI_API_KEY", "gm-test-key");
  vi.stubEnv("UPSTASH_REDIS_REST_URL", "");
  vi.stubEnv("UPSTASH_REDIS_REST_TOKEN", "");
  vi.stubGlobal("fetch", async (url: string | URL, init: RequestInit) => {
    sent.push({
      url: String(url),
      headers: new Headers(init.headers),
      body: JSON.parse(String(init.body)) as Body,
    });
    const next = answers.shift();
    if (!next) throw new Error("unexpected request");
    return next();
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  __resetAllCircuits();
});

describe("Claude request", () => {
  it("moves every system turn to `system` and caches only the stable one", () => {
    const request = toClaudeRequest(messages);
    expect(request.system).toEqual([
      { type: "text", text: "Stable coach rules.", cache_control: { type: "ephemeral" } },
      { type: "text", text: "Today: 2 L water." },
      { type: "text", text: "Answer as JSON." },
    ]);
    expect(request.messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
  });

  it("keeps per-turn system text after the user's message, out of the cached prefix", () => {
    const request = toClaudeRequest([
      { role: "system", content: "Stable coach rules." },
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hey!", cacheBreakpoint: true },
      { role: "user", content: "Leg day?" },
      { role: "system", content: "Today: 2 L water." },
      { role: "system", content: "Answer as JSON." },
    ]);
    expect(request.system).toEqual([
      { type: "text", text: "Stable coach rules.", cache_control: { type: "ephemeral" } },
    ]);
    expect(request.messages).toEqual([
      { role: "user", content: "Hi" },
      { role: "assistant", content: [{ type: "text", text: "Hey!", cache_control: { type: "ephemeral" } }] },
      { role: "user", content: "Leg day?" },
      {
        role: "system",
        content: [
          { type: "text", text: "Today: 2 L water." },
          { type: "text", text: "Answer as JSON." },
        ],
      },
    ]);
    expect(request.usesTurnEffort).toBe(false);
  });

  it("a light turn asks for low effort on its system message, with the beta header", async () => {
    answers = [sse([started, text("Hey!"), ...ended("end_turn")])];
    await collect(
      streamChatCompletion([
        { role: "system", content: "Stable coach rules." },
        { role: "user", content: "selam" },
        { role: "system", content: "", effort: "low" },
      ]),
    );
    const [{ headers, body }] = sent;
    expect(headers.get("anthropic-beta")).toBe("mid-conversation-output-config-2026-07-01");
    expect(body.messages.at(-1)).toEqual({ role: "system", content: [], output_config: { effort: "low" } });
    expect(body).toMatchObject({ output_config: { effort: "medium" } });
  });

  it("no beta header when no turn sets its own effort", async () => {
    answers = [sse([started, text("Ok."), ...ended("end_turn")])];
    await collect(streamChatCompletion(messages));
    expect(sent[0]!.headers.get("anthropic-beta")).toBeNull();
  });

  it("sends the model, effort and room for thinking, and no sampling parameters", async () => {
    answers = [message([thinking, { type: "text", text: "Nice work." }])];
    const reply = await createChatCompletion(messages, { maxTokens: 350, temperature: 0.7 });
    expect(reply.content).toBe("Nice work.");
    const [{ url, body }] = sent;
    expect(url).toBe("https://api.anthropic.com/v1/messages");
    expect(body).toMatchObject({
      model: "claude-haiku-5-5",
      thinking: { type: "adaptive" },
      output_config: { effort: "medium" },
    });
    expect(body.max_tokens as number).toBeGreaterThan(350 + 1000);
    for (const key of ["temperature", "top_p", "top_k", "fallbacks"]) {
      expect(body).not.toHaveProperty(key);
    }
  });

  it("counts cached input in the prompt total", async () => {
    answers = [message([{ type: "text", text: "Ok." }])];
    await createChatCompletion(messages, { usageContext: { userId: "u", operation: "chat" } });
    expect(recordAiUsage).toHaveBeenCalledWith({
      provider: "anthropic",
      context: { userId: "u", operation: "chat" },
      usage: {
        provider: "anthropic",
        prompt_tokens: 4150,
        completion_tokens: 60,
        total_tokens: 4210,
        prompt_cache_hit_tokens: 4000,
        prompt_cache_write_tokens: 50,
      },
    });
  });

  it("retries an overloaded answer, but not a bad request", async () => {
    const error = (status: number) => () =>
      Response.json({ type: "error", error: { type: "x", message: "x" } }, { status });
    answers = [error(529), message([{ type: "text", text: "Ok." }])];
    expect((await createChatCompletion(messages)).content).toBe("Ok.");
    expect(sent).toHaveLength(2);

    answers = [error(400)];
    await expect(createChatCompletion(messages)).rejects.toMatchObject({ code: "AI_UPSTREAM" });
    expect(sent).toHaveLength(3);
  });
});

describe("Claude stream", () => {
  it("yields the text, hides thinking and ends with usage", async () => {
    answers = [
      sse([
        started,
        { type: "content_block_start", index: 0, content_block: thinking },
        { type: "content_block_delta", index: 0, delta: { type: "signature_delta", signature: "s" } },
        text("Do 3 "),
        text("sets."),
        ...ended("end_turn"),
      ]),
    ];
    const events = await collect(streamChatCompletion(messages));
    expect(events.slice(0, 2)).toEqual([
      { type: "delta", content: "Do 3 " },
      { type: "delta", content: "sets." },
    ]);
    expect(events[2]).toMatchObject({
      type: "done",
      finishReason: "stop",
      usage: { prompt_tokens: 4150, completion_tokens: 60 },
    });
  });

  it("reports a reply that hit its ceiling as `length`", async () => {
    answers = [sse([started, text("Cut"), ...ended("max_tokens")])];
    expect((await collect(streamChatCompletion(messages))).at(-1)).toMatchObject({
      finishReason: "length",
    });
  });

  it("a connection cut in the middle is an error, not a finished reply", async () => {
    answers = [sse([started, text("Half a")])];
    await expect(collect(streamChatCompletion(messages))).rejects.toMatchObject({
      code: "AI_UPSTREAM",
    });
  });

  it("a safety decline is not retried and never reaches Gemini", async () => {
    answers = [sse([started, ...ended("refusal", { type: "refusal", category: "bio" })])];
    await expect(collect(ModelRouter.streamText(messages))).rejects.toMatchObject({
      code: "AI_BAD_OUTPUT",
    });
    expect(sent).toHaveLength(1);
  });
});

describe("Claude photo reading", () => {
  it("sends the picture before the question and parses fenced JSON", async () => {
    answers = [message([thinking, { type: "text", text: '```json\n{"quality":{"score":8}}\n```' }])];
    const result = await generateClaudeJson({
      prompt: "Read this plate.",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(result).toEqual({ quality: { score: 8 } });
    // Claude reads only under-18 body scans, which think on high.
    expect(sent[0].body.output_config).toEqual({ effort: "high" });
    expect(sent[0].body.messages[0].content).toEqual([
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: "abc" } },
      { type: "text", text: "Read this plate." },
    ]);
  });
});
