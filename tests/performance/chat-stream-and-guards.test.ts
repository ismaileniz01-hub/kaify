/**
 * K-046: coach replies reached the client in one piece after the whole turn
 * (first byte 3.9 s): chat.service swallowed the orchestrator's deltas.
 * K-047: route guards ran as up to seven serial waves before the model call.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { createSseResponse, SSE_PING, type SseChunk } from "@/lib/api/sse";
import { assertAllInOrder } from "@/lib/api/route-handler";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe("SSE sends a byte before the reply is ready (K-046)", () => {
  it("the first chunk is a ping comment, not the first delta", async () => {
    async function* slow(): AsyncGenerator<SseChunk> {
      await sleep(200);
      yield { event: "delta", data: { content: "hi" } };
    }
    const reader = createSseResponse(slow()).body!.getReader();
    const started = Date.now();
    const first = await reader.read();
    expect(Date.now() - started).toBeLessThan(150);
    expect(new TextDecoder().decode(first.value)).toBe(SSE_PING);
    const rest = await reader.read();
    expect(new TextDecoder().decode(rest.value)).toContain("event: delta");
    await reader.cancel();
  });
});

describe("coach deltas are forwarded as they arrive (K-046)", () => {
  const service = read("lib/services/chat.service.ts");

  it("yields each checked delta inside the orchestrator loop", () => {
    expect(service).toMatch(
      /if \(content && !streamHeld\) \{\s+if \(looksLikeUnsafeCoachText\(assistantText\)\) \{\s+streamHeld = true;\s+\} else \{\s+streamedToClient = true;\s+yield \{ event: "delta", data: \{ content \} \};/,
    );
  });

  it("sends the whole text as one delta only when nothing was streamed", () => {
    expect(service).toMatch(/if \(!streamedToClient\) \{\s+yield \{\s+event: "delta",\s+data: \{ content: assistantText \},/);
  });

  it("an idempotent replay stores the final checked text, not the raw stream", () => {
    expect(read("app/api/chat/[coachId]/route.ts")).toMatch(
      /assistantText: typeof data\.content === "string" \? data\.content : assistantText,/,
    );
  });
});

describe("route guards run in one wave (K-047)", () => {
  it("runs checks concurrently", async () => {
    const started = Date.now();
    await assertAllInOrder([() => sleep(80), () => sleep(80), () => sleep(80), () => sleep(80)]);
    expect(Date.now() - started).toBeLessThan(220);
  });

  it("reports the first failure in list order, not in time order", async () => {
    const early = new Error("first in list");
    const late = new Error("fails sooner");
    await expect(
      assertAllInOrder([
        async () => {
          await sleep(40);
          throw early;
        },
        async () => {
          throw late;
        },
      ]),
    ).rejects.toBe(early);
  });

  it("runRouteGuards uses it", () => {
    expect(read("lib/api/route-handler.ts")).toMatch(/await assertAllInOrder\(checks\);/);
  });

  it("the chat preflight loads the coach in the same wave as its context", () => {
    expect(read("lib/services/chat.service.ts")).toMatch(
      /const \[, profileMeta, state, memories, fitnessContext, crossCoachSnapshot, history, msgCountRow, safetyFacts, coachMemories, progressSnapshots\] =\s+await Promise\.all\(\[\s+coachLookup,/,
    );
  });
});
