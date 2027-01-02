import { z } from "zod";
import { SUPPORTED_LOCALES } from "@/lib/i18n/locales";

export const otpSendSchema = z.object({
  email: z.string().trim().email().max(320),
  recaptchaToken: z.string().min(1).optional(),
  /** The language of the mail. An unknown one must not keep anybody from signing in. */
  locale: z.enum(SUPPORTED_LOCALES).catch("en"),
  /**
   * "login": only addresses with a confirmed account get a code; others get
   * ACCOUNT_NOT_FOUND. "signup" (the default, for older clients) keeps the
   * create-if-missing behaviour.
   */
  intent: z.enum(["login", "signup"]).default("signup"),
});

export const otpVerifySchema = z.object({
  email: z.string().trim().email().max(320),
  token: z.string().trim().min(6).max(6).regex(/^\d{6}$/),
});

export const nativeSessionEstablishSchema = z.object({
  accessToken: z.string().trim().min(20).max(8192),
  refreshToken: z.string().trim().min(10).max(4096),
});

export const nativeSessionRefreshSchema = z
  .object({
    refreshToken: z.string().trim().min(10).max(4096).optional(),
    refresh_token: z.string().trim().min(10).max(4096).optional(),
  })
  .refine(
    (value) => Boolean(value.refreshToken || value.refresh_token),
    { message: "refreshToken is required." },
  );

export const passwordLoginSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(8).max(128),
  recaptchaToken: z.string().min(1).optional(),
});
