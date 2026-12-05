/**
 * K-032: the Creem webhook route (the only way paid access is granted) had
 * no test that ran it. These call POST with real HMAC signatures and pin the
 * status codes Creem relies on: 2xx = done, 503 = retry, 4xx = give up.
 */
import { createHmac } from "node:crypto";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const handleCreemEvent = vi.hoisted(() => vi.fn());
vi.mock("@/lib/services/creem-billing.service", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/services/creem-billing.service")>()),
  handleCreemEvent,
}));

const { POST } = await import("@/app/api/webhooks/creem/route");

const SECRET = "whsec_test_route";
const EVENT = {
  id: "evt_1",
  eventType: "subscription.active",
  created_at: "2026-12-01T00:00:00Z",
  object: { object: "subscription", id: "sub_1" },
};

function sign(body: string, secret = SECRET): string {
  return createHmac("sha256", secret).update(body).digest("hex");
}

function webhook(body: string, signature: string | null): NextRequest {
  const headers = new Headers({ "content-type": "application/json" });
  if (signature !== null) headers.set("creem-signature", signature);
  return new NextRequest("https://kaifyai.org/api/webhooks/creem", { method: "POST", body, headers });
}

beforeEach(() => {
  vi.stubEnv("CREEM_WEBHOOK_SECRET", SECRET);
  handleCreemEvent.mockReset();
});
afterEach(() => vi.unstubAllEnvs());

describe("POST /api/webhooks/creem (K-032)", () => {
  it("processes a correctly signed event once and answers 200", async () => {
    handleCreemEvent.mockResolvedValue({ ok: true });
    const body = JSON.stringify(EVENT);

    const res = await POST(webhook(body, sign(body)));

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ received: true, skipped: false });
    expect(handleCreemEvent).toHaveBeenCalledTimes(1);
    expect(handleCreemEvent.mock.calls[0]![0]).toMatchObject({ eventId: "evt_1", eventType: "subscription.active" });
  });

  it("rejects a missing, wrong-secret or tampered signature with 401 and grants nothing", async () => {
    const body = JSON.stringify(EVENT);
    const tampered = JSON.stringify({ ...EVENT, object: { object: "subscription", id: "sub_attacker" } });

    for (const req of [
      webhook(body, null),
      webhook(body, sign(body, "another_secret")),
      webhook(tampered, sign(body)),
    ]) {
      const res = await POST(req);
      expect(res.status).toBe(401);
    }
    expect(handleCreemEvent).not.toHaveBeenCalled();
  });

  it("answers 503 (retry later) when the secret is not configured", async () => {
    vi.stubEnv("CREEM_WEBHOOK_SECRET", "");
    const body = JSON.stringify(EVENT);
    const res = await POST(webhook(body, sign(body)));
    expect(res.status).toBe(503);
    expect(handleCreemEvent).not.toHaveBeenCalled();
  });

  it("answers 400 for a signed body that is not a usable event", async () => {
    for (const body of ["not json", JSON.stringify({ eventType: "x", object: {} }), JSON.stringify({ id: "evt_2" })]) {
      const res = await POST(webhook(body, sign(body)));
      expect(res.status).toBe(400);
    }
    expect(handleCreemEvent).not.toHaveBeenCalled();
  });

  it("asks Creem to retry (503) on a retryable failure and to stop (422) otherwise", async () => {
    const body = JSON.stringify(EVENT);
    handleCreemEvent.mockResolvedValueOnce({ ok: false, reason: "db_unavailable", retryable: true });
    expect((await POST(webhook(body, sign(body)))).status).toBe(503);
    handleCreemEvent.mockResolvedValueOnce({ ok: false, reason: "unknown_customer", retryable: false });
    expect((await POST(webhook(body, sign(body)))).status).toBe(422);
  });

  it("refuses a body over the size limit with 413 before checking it", async () => {
    const body = JSON.stringify({ ...EVENT, pad: "x".repeat(300 * 1024) });
    const res = await POST(webhook(body, sign(body)));
    expect(res.status).toBe(413);
    expect(handleCreemEvent).not.toHaveBeenCalled();
  });
});
