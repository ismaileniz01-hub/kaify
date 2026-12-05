/**
 * Minimal Server-Sent Events helpers for streaming chat responses.
 *
 * The chat route pre-flights auth + quota (returning a normal JSON envelope on
 * failure), then streams the assistant reply as SSE: incremental `delta` events
 * followed by a terminal `done` event that carries the `warning_trigger`
 * (LIMIT_80 / LIMIT_100) and usage metadata — mirroring the response.ts shape.
 */

export type SseChunk = {
  event: string;
  data: unknown;
};

export function encodeSseChunk(chunk: SseChunk): string {
  return `event: ${chunk.event}\ndata: ${JSON.stringify(chunk.data)}\n\n`;
}

/** SSE comment line: clients ignore it; proxies see bytes flowing. */
export const SSE_PING = ": ping\n\n";
/** K-046: keep-alive while the server is still preparing or repairing a reply. */
export const SSE_PING_INTERVAL_MS = 15_000;

export function createSseResponse(
  generator: AsyncGenerator<SseChunk>,
  options?: {
    onDisconnect?: () => void;
    /**
     * K-026: keep running the generator to the end after the client leaves,
     * so the reply is stored (and the quota settled) instead of being lost.
     */
    completeOnDisconnect?: boolean;
  },
): Response {
  const encoder = new TextEncoder();
  const iterator = generator[Symbol.asyncIterator]();
  let detached = false;

  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      // K-046: the first byte goes out at once instead of after the whole
      // preflight, and a ping every 15 s keeps idle proxies from cutting
      // the stream while a reply is being checked or repaired.
      const ping = () => {
        if (detached) return;
        try {
          controller.enqueue(encoder.encode(SSE_PING));
        } catch {
          // closed or client gone; the read loop handles it
        }
      };
      ping();
      const keepAlive = setInterval(ping, SSE_PING_INTERVAL_MS);
      try {
        for (;;) {
          const { value, done } = await iterator.next();
          if (done) break;
          if (detached) continue;
          try {
            controller.enqueue(encoder.encode(encodeSseChunk(value)));
          } catch (enqueueError) {
            if (!options?.completeOnDisconnect) throw enqueueError;
            detached = true;
          }
        }
      } catch {
        try {
          controller.enqueue(
            encoder.encode(
              encodeSseChunk({
                event: "error",
                data: { code: "STREAM_ERROR" },
              }),
            ),
          );
        } catch {
          // Controller may already be closed.
        }
      } finally {
        clearInterval(keepAlive);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
    async cancel() {
      if (options?.completeOnDisconnect) {
        detached = true;
        options.onDisconnect?.();
        return;
      }
      options?.onDisconnect?.();
      try {
        await iterator.return?.(undefined);
      } catch {
        // ignore
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
