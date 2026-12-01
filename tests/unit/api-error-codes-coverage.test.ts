/**
 * Every error code the API can return must have its own user-facing copy.
 * Regression: OTP_RESEND_COOLDOWN fell through to INTERNAL_ERROR, so a
 * "wait a minute" answer showed up as "a technical error on our side".
 */
import { describe, expect, it, vi } from "vitest";
import { API_ERROR_STATUS } from "@/lib/api/errors";
import { apiErrorMessage } from "@/lib/i18n/api-error";
import en from "@/lib/lang/en.json";
import tr from "@/lib/lang/tr.json";

const t = (key: string) => `L:${key}`;
const codes = Object.keys(API_ERROR_STATUS).filter((code) => code !== "INTERNAL_ERROR");

describe("API error codes have their own copy", () => {
  it.each(codes)("%s is not shown as a technical error", (code) => {
    expect(apiErrorMessage(code, t)).not.toBe("L:errors.INTERNAL_ERROR");
  });

  it.each(codes.filter((code) => code !== "QUOTA_EXCEEDED"))(
    "%s has English and Turkish text",
    (code) => {
      const key = `errors.${code}`;
      expect((en as Record<string, string>)[key]).toBeTruthy();
      expect((tr as Record<string, string>)[key]).toBeTruthy();
    },
  );
});

describe("sendEmailLoginCode cooldown", () => {
  it("reports the cooldown and the seconds left", async () => {
    vi.resetModules();
    vi.doMock("@/lib/api/client", async () => {
      const actual = await vi.importActual<typeof import("@/lib/api/client")>("@/lib/api/client");
      return {
        ...actual,
        apiPost: vi.fn(async () => {
          throw new actual.ApiClientError("OTP_RESEND_COOLDOWN", "wait", {
            retryAfterSeconds: 42,
          });
        }),
      };
    });
    const { sendEmailLoginCode, isOtpResendCooldown } = await import("@/lib/auth/email-otp");
    const result = await sendEmailLoginCode("a@example.com");
    expect(isOtpResendCooldown(result)).toBe(true);
    expect(result).toMatchObject({ ok: false, retryAfterSeconds: 42 });
    vi.doUnmock("@/lib/api/client");
  });
});
