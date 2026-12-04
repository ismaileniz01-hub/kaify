import { describe, expect, it } from "vitest";
import { hashUserId, scrubSentryEvent } from "@/lib/sentry/scrub";
import type { ErrorEvent } from "@sentry/nextjs";

describe("scrubSentryEvent", () => {
  it("hashes user id and drops email/ip", () => {
    const event = scrubSentryEvent({
      user: {
        id: "user-123",
        email: "a@b.com",
        username: "alex",
        ip_address: "1.2.3.4",
      },
      message: "Failed for a@b.com",
    } as unknown as ErrorEvent);

    expect(event.user?.email).toBeUndefined();
    expect(event.user?.username).toBeUndefined();
    expect(event.user?.ip_address).toBeUndefined();
    expect(event.user?.id).toBe(hashUserId("user-123"));
    expect(event.message).toBe("Failed for [email redacted]");
  });

  it("scrubs breadcrumbs, extras, and request bodies", () => {
    const event = scrubSentryEvent({
      breadcrumbs: [
        {
          message: "posted token=secret to user@x.com",
          data: { authorization: "Bearer abc", note: "ok" },
        },
      ],
      extra: { password: "hunter2", nested: { email: "x@y.z" } },
      request: {
        cookies: { a: "1" },
        headers: { authorization: "Bearer xyz", "content-type": "application/json" },
        data: { token: "abc", safe: "keep" },
        query_string: "email=user@x.com&q=1",
      },
    } as unknown as ErrorEvent);

    expect(event.request?.cookies).toBeUndefined();
    expect(event.request?.headers?.authorization).toBeUndefined();
    expect(event.request?.headers?.["content-type"]).toBe("application/json");
    // K-061: bodies and query strings never leave the server.
    expect(event.request?.data).toBe("[body removed]");
    expect(event.request?.query_string).toBeUndefined();
    expect(event.extra).toEqual({ password: "[redacted]", nested: { email: "[redacted]" } });
    expect(event.breadcrumbs?.[0]?.message).toContain("[email redacted]");
    expect(event.breadcrumbs?.[0]?.data?.authorization).toBe("[redacted]");
  });

  it("K-061: only allowlisted headers and no secrets in messages, urls or tags", () => {
    const jwt = "eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyIn0.c2lnbmF0dXJlX3ZhbHVl";
    const event = scrubSentryEvent({
      user: { id: "u-1", segment: "pro", geo: { city: "Izmir" } },
      request: {
        method: "POST",
        url: "https://kaifyai.org/api/auth/callback?code=abc123&email=a@b.com",
        headers: {
          "user-agent": "Mozilla/5.0",
          "x-request-id": "req-1",
          "x-forwarded-for": "203.0.113.9",
          "x-supabase-auth": jwt,
          "x-api-key": "sk_live_123",
        },
        data: "{\"message\":\"I weigh 92 kg and have knee pain\"}",
      },
      exception: {
        values: [{ type: "Error", value: `refresh failed for a@b.com with ${jwt} from 198.51.100.4` }],
      },
      tags: { access_token: "t", route: "POST /api/chat/kai" },
      contexts: { details: { sessionId: "s", otpCode: "123456", weightKg: 92 } },
      breadcrumbs: [{ category: "fetch", data: { url: "/api/x?token=abc", method: "GET" } }],
    } as unknown as ErrorEvent);

    expect(event.user).toEqual({ id: hashUserId("u-1") });
    expect(event.request?.headers).toEqual({ "user-agent": "Mozilla/5.0", "x-request-id": "req-1" });
    expect(event.request?.url).toBe("https://kaifyai.org/api/auth/callback?[query removed]");
    expect(event.request?.data).toBe("[body removed]");
    const value = event.exception?.values?.[0]?.value ?? "";
    expect(value).not.toContain("a@b.com");
    expect(value).not.toContain(jwt);
    expect(value).not.toContain("198.51.100.4");
    expect(event.tags).toEqual({ access_token: "[redacted]", route: "POST /api/chat/kai" });
    expect(event.contexts?.details).toEqual({ sessionId: "[redacted]", otpCode: "[redacted]", weightKg: 92 });
    expect(event.breadcrumbs?.[0]?.data?.url).toBe("/api/x?[query removed]");
  });
});
