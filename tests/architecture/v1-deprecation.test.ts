/**
 * K-107: every legacy path said "Deprecation: true" (not an RFC 9745 date),
 * pointed at /api/v1/profile whatever it was, carried a 2027-01-01 Sunset
 * while the app itself still calls these paths, and paths with no v1
 * counterpart were told to move anyway.
 */
import { describe, expect, it } from "vitest";
import {
  isLegacyPublicApi,
  legacyApiDeprecationHeaders,
  v1SuccessorPath,
} from "@/lib/api/v1-manifest";

describe("legacy API deprecation (K-107)", () => {
  it("marks user-facing legacy paths as legacy", () => {
    expect(isLegacyPublicApi("/api/profile")).toBe(true);
    expect(isLegacyPublicApi("/api/market/purchase")).toBe(true);
  });

  it("excludes v1, cron, admin, and webhooks", () => {
    expect(isLegacyPublicApi("/api/v1/profile")).toBe(false);
    expect(isLegacyPublicApi("/api/cron/cleanup")).toBe(false);
    expect(isLegacyPublicApi("/api/admin/overview")).toBe(false);
    expect(isLegacyPublicApi("/api/webhooks/creem")).toBe(false);
  });

  it("points each path at its own successor", () => {
    expect(legacyApiDeprecationHeaders("/api/market/purchase")?.Link).toBe(
      '</api/v1/market/purchase>; rel="successor-version"',
    );
    expect(v1SuccessorPath("/api/chat/maya")).toBe("/api/v1/chat/maya");
    expect(v1SuccessorPath("/api/chat/messages/abc/")).toBe("/api/v1/chat/messages/abc");
  });

  it("uses an RFC 9745 date and no Sunset", () => {
    const headers = legacyApiDeprecationHeaders("/api/profile")!;
    expect(headers.Deprecation).toMatch(/^@\d{10}$/);
    expect(headers).not.toHaveProperty("Sunset");
  });

  it("paths with no v1 counterpart get no deprecation", () => {
    expect(v1SuccessorPath("/api/market/does-not-exist")).toBeNull();
    expect(legacyApiDeprecationHeaders("/api/market/does-not-exist")).toBeNull();
  });
});
