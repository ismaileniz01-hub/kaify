/**
 * K-026: leaving the chat mid-reply cancelled the stream, aborted the
 * provider, lost the answer and kept the quota. With completeOnDisconnect the
 * generator runs to the end, so the reply is stored and the quota settled.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it, vi } from "vitest";
import { createSseResponse, type SseChunk } from "@/lib/api/sse";

function replyGenerator(log: string[]) {
  return (async function* (): AsyncGenerator<SseChunk> {
    try {
      for (let i = 0; i < 5; i += 1) {
        await new Promise((r) => setTimeout(r, 5));
        log.push(`delta-${i}`);
        yield { event: "delta", data: { content: `part ${i}` } };
      }
      log.push("stored");
      yield { event: "done", data: { messageId: "m1" } };
    } finally {
      log.push("finally");
    }
  })();
}

async function cancelAfterFirstChunk(response: Response) {
  const reader = response.body!.getReader();
  await reader.read();
  await reader.cancel();
}

describe("SSE completeOnDisconnect (K-026)", () => {
  it("keeps generating and storing after the client leaves", async () => {
    const log: string[] = [];
    const onDisconnect = vi.fn();
    const response = createSseResponse(replyGenerator(log), {
      completeOnDisconnect: true,
      onDisconnect,
    });
    await cancelAfterFirstChunk(response);
    await vi.waitFor(() => expect(log).toContain("finally"), { timeout: 2000 });
    expect(log).toContain("stored");
    expect(log.filter((l) => l.startsWith("delta-"))).toHaveLength(5);
    expect(onDisconnect).toHaveBeenCalledOnce();
  });

  it("without the option, leaving still stops the generator", async () => {
    const log: string[] = [];
    const response = createSseResponse(replyGenerator(log));
    await cancelAfterFirstChunk(response);
    await vi.waitFor(() => expect(log).toContain("finally"), { timeout: 2000 });
    expect(log).not.toContain("stored");
  });
});

describe("chat route and retry line (K-026)", () => {
  const route = readFileSync(join(process.cwd(), "app/api/chat/[coachId]/route.ts"), "utf8");

  it("the chat stream completes on the server instead of aborting the provider", () => {
    expect(route).toContain("completeOnDisconnect: true");
    expect(route).not.toMatch(/onDisconnect:\s*\(\)\s*=>\s*abort\.abort\(\)/);
  });

  it("the retry line is not stored as a coach message", () => {
    // K-110: the helper moved out of chat.service.ts.
    const context = readFileSync(join(process.cwd(), "lib/services/chat-reply-context.ts"), "utf8").replace(/\r\n/g, "\n");
    const start = context.indexOf("export async function persistAndDoneCoachRetry(");
    const end = context.indexOf("\n}\n", start);
    expect(start).toBeGreaterThan(0);
    expect(context.slice(start, end)).not.toContain(".insert(");
  });
});
