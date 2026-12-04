/**
 * K-114: a 5xx response, its log line and its Sentry event share the request
 * id, so a user report ("it failed at 14:02") can be traced.
 */
import { describe, expect, it, vi } from "vitest";

const logged: Record<string, unknown>[] = [];
vi.mock("@/lib/logger", () => ({
  logger: {
    error: (_msg: string, meta: Record<string, unknown>) => logged.push(meta),
    warn: vi.fn(),
    info: vi.fn(),
    debug: vi.fn(),
  },
}));
const captured: Record<string, unknown>[] = [];
vi.mock("@/lib/observability/capture", () => ({
  captureServerError: (_e: unknown, ctx: Record<string, unknown>) => captured.push(ctx),
}));
vi.mock("@/lib/resilience/error-monitor", () => ({
  recordApiError: async () => ({ spikeDetected: false }),
}));

import { handleApiError } from "@/lib/api/response";
import { ApiError } from "@/lib/api/errors";

describe("K-114: request id on server errors", () => {
  it("unexpected and 5xx errors carry the request id to logs and Sentry", () => {
    handleApiError(new Error("boom"), { route: "GET /api/x", requestId: "req-abc" });
    handleApiError(new ApiError("INTERNAL_ERROR", "bad"), { route: "GET /api/y", requestId: "req-def" });
    expect(logged.map((m) => m.requestId)).toEqual(["req-abc", "req-def"]);
    expect(captured.map((c) => c.requestId)).toEqual(["req-abc", "req-def"]);
    expect(captured[0].route).toBe("GET /api/x");
  });
});
