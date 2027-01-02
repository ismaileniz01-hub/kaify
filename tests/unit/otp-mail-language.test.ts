import { describe, expect, it } from "vitest";
import texts from "@/supabase/email-templates/texts.json";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";
import { otpSendSchema } from "@/lib/validations/auth-otp.schema";

const locale = (value?: unknown) => otpSendSchema.parse({ email: "a@example.com", locale: value }).locale;

describe("language of the login mail", () => {
  it("is asked for and written in every language of the app", () => {
    for (const code of SUPPORTED_LOCALES) expect(locale(code)).toBe(code);
    expect(Object.keys(texts).sort()).toEqual([...SUPPORTED_LOCALES].sort());
  });

  it("is English for an unknown or missing language, and never stops the mail", () => {
    expect([locale(), locale("xx"), locale(5)]).toEqual(["en", "en", "en"]);
  });
});
