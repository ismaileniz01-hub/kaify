/**
 * K-117: real-user Core Web Vitals reach the logs without personal data.
 */
import { describe, expect, it, vi } from "vitest";

const { info } = vi.hoisted(() => ({ info: vi.fn() }));
vi.mock("@/lib/logger", () => ({
  logger: { info, warn: vi.fn(), error: vi.fn(), debug: vi.fn(), child: () => ({ info }) },
}));
vi.mock("@/lib/api/rate-guard", async (orig) => ({
  ...(await orig<typeof import("@/lib/api/rate-guard")>()),
  enforcePublicRateLimit: async () => undefined,
}));

import { POST } from "@/app/api/rum/route";
import { routeShape } from "@/lib/observability/rum";
import { NextRequest } from "next/server";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const post = (body: unknown) =>
  POST(
    new NextRequest("http://localhost/api/rum", {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost" },
      body: JSON.stringify(body),
    }),
  );

describe("K-117: RUM beacon", () => {
  it("logs a valid vital with a route shape, not the raw path", async () => {
    const res = await post({
      name: "LCP",
      value: 2310.4,
      rating: "needs-improvement",
      path: "/u/2f1c0b9e-1111-4222-8333-444455556666/chat?email=a@b.com",
    });
    expect(res.status).toBe(200);
    const meta = info.mock.calls.find((c) => c[0] === "rum.vital")?.[1] as Record<string, unknown>;
    expect(meta).toMatchObject({ metric: "LCP", value: 2310, rating: "needs-improvement", route: "/u/:id/chat" });
    expect(JSON.stringify(meta)).not.toContain("a@b.com");
  });

  it("rejects anything that is not a known vital", async () => {
    expect((await post({ name: "XSS", value: 1, rating: "good", path: "/" })).status).toBe(400);
    expect((await post({ name: "CLS", value: -1, rating: "good", path: "/" })).status).toBe(400);
  });

  it("route shapes drop ids, numbers and emails", () => {
    expect(routeShape("/market/items/42?ref=x")).toBe("/market/items/:id");
    expect(routeShape("/invite/a@b.com")).toBe("/invite/:id");
    expect(routeShape("/")).toBe("/");
  });

  it("the beacon is mounted in the root layout", () => {
    const layout = readFileSync(join(process.cwd(), "app/layout.tsx"), "utf8");
    expect(layout).toContain("<WebVitalsBeacon />");
  });
});
