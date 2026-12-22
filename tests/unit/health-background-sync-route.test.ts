/**
 * Background step upload (owner's picks 2b/2c, 2026-12-22). A device sync
 * token proves the user; it can write step counts only, its platform sets
 * the source, and withdrawn health consent stops it for good.
 */
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  createHealthSyncToken,
  hashHealthSyncToken,
  healthSyncHashesEqual,
  isWellFormedHealthSyncToken,
  readHealthSyncBearer,
} from "@/lib/health/sync-token";

const h = vi.hoisted(() => ({
  resolve: vi.fn(),
  revoke: vi.fn(),
  sync: vi.fn(),
  consent: vi.fn(),
}));

vi.mock("@/lib/api/rate-guard", () => ({
  enforceUserRateLimit: async () => undefined,
  enforcePublicRateLimit: async () => undefined,
}));
vi.mock("@/lib/repositories/health-sync-token.repository", () => ({
  resolveHealthSyncToken: h.resolve,
  revokeHealthSyncTokens: h.revoke,
  issueHealthSyncToken: vi.fn(),
}));
vi.mock("@/lib/services/analytics.service", () => ({ syncHealthSteps: h.sync }));
vi.mock("@/lib/services/consent.service", () => ({ hasActiveConsentAsService: h.consent }));

const { POST } = await import("@/app/api/health/steps/background/route");

const TOKEN = createHealthSyncToken();
const BODY = {
  entries: [
    { date: "2026-12-22", steps: 8123, source: "manual", timeZone: "Europe/Istanbul" },
    { date: "2026-12-21", steps: 10400, timeZone: "Europe/Istanbul" },
  ],
};

function request(body: unknown, auth: string | null = `Bearer ${TOKEN}`): NextRequest {
  const headers = new Headers({ "content-type": "application/json" });
  if (auth) headers.set("authorization", auth);
  return new NextRequest("https://kaifyai.org/api/health/steps/background", {
    method: "POST",
    body: JSON.stringify(body),
    headers,
  });
}

beforeEach(() => {
  h.resolve.mockReset().mockResolvedValue({ id: "t1", userId: "user-1", platform: "ios" });
  h.revoke.mockReset().mockResolvedValue(undefined);
  h.sync.mockReset().mockResolvedValue(undefined);
  h.consent.mockReset().mockResolvedValue(true);
});

describe("sync token", () => {
  it("is 256 random bits with a fixed prefix, stored only as a SHA-256 hash", () => {
    const a = createHealthSyncToken();
    const b = createHealthSyncToken();
    expect(a).not.toBe(b);
    expect(isWellFormedHealthSyncToken(a)).toBe(true);
    expect(hashHealthSyncToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashHealthSyncToken(a)).not.toContain(a.slice(4, 20));
    expect(healthSyncHashesEqual(hashHealthSyncToken(a), hashHealthSyncToken(a))).toBe(true);
    expect(healthSyncHashesEqual(hashHealthSyncToken(a), hashHealthSyncToken(b))).toBe(false);
  });

  it("only accepts a well-formed Bearer token", () => {
    expect(readHealthSyncBearer(`Bearer ${TOKEN}`)).toBe(TOKEN);
    expect(readHealthSyncBearer(null)).toBeNull();
    expect(readHealthSyncBearer("Bearer eyJhbGciOiJIUzI1NiJ9.x.y")).toBeNull();
    expect(readHealthSyncBearer(`Basic ${TOKEN}`)).toBeNull();
  });
});

describe("POST /api/health/steps/background", () => {
  it("saves the days with the source set by the token's platform", async () => {
    const res = await POST(request(BODY));
    expect(res.status).toBe(200);
    expect(h.sync).toHaveBeenCalledTimes(1);
    const [userId, entries] = h.sync.mock.calls[0]!;
    expect(userId).toBe("user-1");
    expect(entries).toEqual([
      { date: "2026-12-22", steps: 8123, source: "healthkit", timeZone: "Europe/Istanbul" },
      { date: "2026-12-21", steps: 10400, source: "healthkit", timeZone: "Europe/Istanbul" },
    ]);
  });

  it("labels Android uploads as Health Connect", async () => {
    h.resolve.mockResolvedValue({ id: "t2", userId: "user-2", platform: "android" });
    await POST(request(BODY));
    expect(h.sync.mock.calls[0]![1].every((e: { source: string }) => e.source === "health_connect")).toBe(true);
  });

  it("refuses a missing, malformed or revoked token with 401 and writes nothing", async () => {
    expect((await POST(request(BODY, null))).status).toBe(401);
    expect((await POST(request(BODY, "Bearer not-a-token"))).status).toBe(401);
    h.resolve.mockResolvedValue(null);
    expect((await POST(request(BODY))).status).toBe(401);
    expect(h.sync).not.toHaveBeenCalled();
  });

  it("revokes every token and writes nothing once health consent is withdrawn", async () => {
    h.consent.mockResolvedValue(false);
    const res = await POST(request(BODY));
    expect(res.status).toBe(401);
    expect(h.revoke).toHaveBeenCalledWith("user-1");
    expect(h.sync).not.toHaveBeenCalled();
  });

  it("rejects bad step data and unknown time zones", async () => {
    expect((await POST(request({ entries: [{ date: "2026-12-22", steps: -5 }] }))).status).toBe(400);
    expect(
      (await POST(request({ entries: [{ date: "2026-12-22", steps: 5, timeZone: "Mars/Olympus" }] }))).status,
    ).toBe(400);
    expect(h.sync).not.toHaveBeenCalled();
  });
});
