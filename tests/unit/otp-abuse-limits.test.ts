/**
 * K-017: wrong codes from one IP must not lock the address owner out.
 * K-014: the captcha-free native OTP path has its own per-IP budget.
 * Runs on the in-memory limiter (no Upstash in tests).
 */
import { randomUUID } from "crypto";
import { describe, expect, it } from "vitest";
import {
  OTP_NATIVE_SEND_IP_LIMIT,
  OTP_VERIFY_EMAIL_CEILING,
  OTP_VERIFY_TARGET_RATE_LIMIT,
  enforceNativeOtpSendBudget,
  enforceOtpVerifyTargetRateLimit,
} from "@/lib/api/rate-guard";

async function attempts(n: number, run: () => Promise<void>): Promise<void> {
  for (let i = 0; i < n; i += 1) await run();
}

describe("OTP verify limit (K-017)", () => {
  it("blocks the guessing IP but not the owner's IP", async () => {
    const email = randomUUID();
    await attempts(OTP_VERIFY_TARGET_RATE_LIMIT.requests, () =>
      enforceOtpVerifyTargetRateLimit(email, "6.6.6.6"),
    );

    await expect(enforceOtpVerifyTargetRateLimit(email, "6.6.6.6")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
    await expect(enforceOtpVerifyTargetRateLimit(email, "5.5.5.5")).resolves.toBeUndefined();
  });

  it("still caps distributed guessing per email", async () => {
    const email = randomUUID();
    const perIp = OTP_VERIFY_TARGET_RATE_LIMIT.requests;
    const ips = Math.ceil(OTP_VERIFY_EMAIL_CEILING.requests / perIp);
    for (let i = 0; i < ips; i += 1) {
      await attempts(perIp, () => enforceOtpVerifyTargetRateLimit(email, `10.0.0.${i}`));
    }

    await expect(enforceOtpVerifyTargetRateLimit(email, "10.0.1.1")).rejects.toMatchObject({
      code: "RATE_LIMITED",
    });
  });
});

describe("native OTP send budget (K-014)", () => {
  it("caps captcha-free sends per IP", async () => {
    const ip = `native-${randomUUID()}`;
    await attempts(OTP_NATIVE_SEND_IP_LIMIT.requests, () => enforceNativeOtpSendBudget(ip));

    await expect(enforceNativeOtpSendBudget(ip)).rejects.toMatchObject({ code: "RATE_LIMITED" });
    await expect(enforceNativeOtpSendBudget(`native-${randomUUID()}`)).resolves.toBeUndefined();
  });
});
