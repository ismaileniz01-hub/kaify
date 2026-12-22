import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const deliverAlert = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/observability/alert-webhook", () => ({ deliverAlert }));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { isAppHostname } from "@/lib/app-url";
import { assertAdminMfa } from "@/lib/auth/mfa-server";
import { resetFieldCryptoCacheForTests } from "@/lib/security/field-crypto";
import { recaptchaExpectedHostnames } from "@/lib/security/recaptcha";
import { alertIfFieldEncryptionOff } from "@/lib/startup/encryption-alert";

const token = (aal: string) =>
  `h.${Buffer.from(JSON.stringify({ aal })).toString("base64url")}.s`;

afterEach(() => {
  vi.unstubAllEnvs();
  resetFieldCryptoCacheForTests();
  deliverAlert.mockClear();
});

describe("admin access needs an authenticator app", () => {
  it("refuses an admin who has none, and says how to go on", () => {
    expect(() => assertAdminMfa({ accessToken: token("aal1"), verifiedTotp: false })).toThrowError(
      expect.objectContaining({ code: "STEP_UP_REQUIRED", details: { reason: "mfa_enroll_required" } }),
    );
  });

  it("refuses an unverified session and accepts a verified one", () => {
    expect(() => assertAdminMfa({ accessToken: token("aal1"), verifiedTotp: true })).toThrowError(
      expect.objectContaining({ details: { reason: "mfa_required" } }),
    );
    expect(() => assertAdminMfa(null)).toThrowError(expect.objectContaining({ details: { reason: "mfa_required" } }));
    expect(() => assertAdminMfa({ accessToken: token("aal2"), verifiedTotp: true })).not.toThrow();
  });

  it("has a break-glass that only covers a missing app", () => {
    vi.stubEnv("ADMIN_TOTP_OPTIONAL", "1");
    expect(() => assertAdminMfa({ accessToken: token("aal1"), verifiedTotp: false })).not.toThrow();
    expect(() => assertAdminMfa({ accessToken: token("aal1"), verifiedTotp: true })).toThrow();
  });

  it("guards every admin route and the unlock itself", () => {
    expect(readFileSync("lib/api/admin-guard.ts", "utf8")).toContain("await requireAdminMfa()");
    expect(readFileSync("app/api/admin/hub/verify/route.ts", "utf8")).toContain("assertAdminMfa(");
    expect(readFileSync("components/admin/AdminHubGate.tsx", "utf8")).toContain('"/settings/security"');
  });
});

describe("missing encryption key", () => {
  it("raises a critical alert in production", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATA_ENCRYPTION_KEY", "");
    expect(await alertIfFieldEncryptionOff()).toBe(true);
    vi.stubEnv("DATA_ENCRYPTION_KEY", "k1:too-short");
    resetFieldCryptoCacheForTests();
    expect(await alertIfFieldEncryptionOff()).toBe(true);
    expect(deliverAlert).toHaveBeenCalledTimes(2);
    expect(deliverAlert).toHaveBeenCalledWith(
      expect.objectContaining({ alertType: "field_encryption_off", severity: "critical" }),
    );
  });

  it("is quiet with a valid key", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${Buffer.alloc(32, 7).toString("base64")}`);
    expect(await alertIfFieldEncryptionOff()).toBe(false);
    expect(deliverAlert).not.toHaveBeenCalled();
  });
});

describe("trusted domains", () => {
  it("trusts only the domain Kaify owns", () => {
    expect(isAppHostname("kaifyai.org")).toBe(true);
    expect(isAppHostname("kaify.org")).toBe(false);
    expect(isAppHostname("www.kaify.org")).toBe(false);
    expect(recaptchaExpectedHostnames()).not.toContain("kaify.org");
  });

  it("names no other kaify domain in shipped code", () => {
    const files = execFileSync("git", ["ls-files", "app", "components", "lib", "android", "ios", "native-app", "public", "middleware.ts", ".env.example"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => /\.(tsx?|json|xml|plist|swift|java|kt|html|txt|example)$/.test(f));
    const found = files.filter((f) => {
      try {
        return /(?<![a-z])kaify\.org/i.test(readFileSync(f, "utf8"));
      } catch {
        return false;
      }
    });
    expect(found).toEqual([]);
  });
});
