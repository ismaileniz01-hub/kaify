import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

const deliverAlert = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/observability/alert-webhook", () => ({ deliverAlert }));
vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

import { isAppHostname } from "@/lib/app-url";
import { resetFieldCryptoCacheForTests } from "@/lib/security/field-crypto";
import { recaptchaExpectedHostnames } from "@/lib/security/recaptcha";
import { alertIfFieldEncryptionOff } from "@/lib/startup/encryption-alert";

afterEach(() => {
  vi.unstubAllEnvs();
  resetFieldCryptoCacheForTests();
  deliverAlert.mockClear();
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
