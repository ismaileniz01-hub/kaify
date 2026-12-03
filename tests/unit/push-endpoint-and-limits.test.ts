/**
 * K-086: push subscriptions accept only real Web Push service endpoints.
 * K-090: cheap-to-call write endpoints carry a per-user limit.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";
import { isPushServiceEndpoint } from "@/lib/push/endpoint-allowlist";
import { AI_RATE_LIMITS } from "@/lib/api/rate-guard";

describe("push endpoint allowlist (K-086)", () => {
  it.each([
    "https://fcm.googleapis.com/fcm/send/abc:def",
    "https://updates.push.services.mozilla.com/wpush/v2/gAAAA",
    "https://web.push.apple.com/QGz3...",
    "https://wns2-par02p.notify.windows.com/w/?token=x",
  ])("accepts %s", (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(true);
  });

  it.each([
    "https://evil.example/collect",
    "https://fcmXgoogleapis.com/fcm/send/x",
    "https://fcm.googleapis.com.evil.example/x",
    "https://push.apple.com.evil.example/x",
    "http://fcm.googleapis.com/fcm/send/x",
    "https://fcm.googleapis.com:8443/fcm/send/x",
    "https://user:pass@fcm.googleapis.com/fcm/send/x",
    "https://169.254.169.254/latest/meta-data",
    "not a url",
  ])("rejects %s", (endpoint) => {
    expect(isPushServiceEndpoint(endpoint)).toBe(false);
  });
});

describe("per-user write limits (K-090)", () => {
  const source = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

  it("limits support, push subscribe and consent writes per user", () => {
    expect(AI_RATE_LIMITS.support_message.requests).toBeLessThanOrEqual(20);
    expect(source("app/api/support/route.ts")).toContain('rateLimit: "support_message"');
    expect(source("app/api/support/route.ts")).toContain("MAX_SUPPORT_MESSAGE_CHARS");
    expect(source("app/api/push/subscribe/route.ts")).toContain('rateLimit: "push_subscribe"');
    expect(source("app/api/push/subscribe/route.ts")).toContain(".refine(isPushServiceEndpoint");
    const consent = source("app/api/consent/route.ts");
    expect(consent).toContain('{ route: "POST /api/consent", rateLimit: "consent_write" }');
    expect(consent).toContain('{ route: "DELETE /api/consent", rateLimit: "consent_write" }');
  });

  it("reads the events beacon with a body cap", () => {
    const events = source("app/api/events/route.ts");
    expect(events).toContain("parseJsonWithLimit(request, MAX_EVENT_BODY_BYTES)");
    expect(events).not.toContain("request.json()");
  });
});
