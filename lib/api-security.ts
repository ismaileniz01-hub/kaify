import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getDisposableRisk } from "./disposable-domains";
import { logger } from "@/lib/logger";
import { validateRecaptcha as verifyRecaptchaToken } from "@/lib/security/recaptcha";
import { isNativeShellOrigin, isNativeWebViewRequest } from "@/lib/native/webview-request";

// ──────────────────────────────────────────────
// 1. Zod Schemas — Tüm API route'ları için
// ──────────────────────────────────────────────

export const waitlistSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required")
    .max(254, "Email too long")
    .email("Invalid email format"),
  firstName: z
    .string()
    .trim()
    .max(100, "First name too long")
    .optional()
    .default("Unknown"),
  lastName: z
    .string()
    .trim()
    .max(100, "Last name too long")
    .optional(),
  recaptchaToken: z.string().min(1, "reCAPTCHA token is required"),
  honeypot: z.string().max(0, "Bot detected").optional(),
});

export const subscribeSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "Email is required")
    .max(254, "Email too long")
    .email("Invalid email format"),
  firstName: z
    .string()
    .trim()
    .max(100, "First name too long")
    .optional()
    .default("Unknown"),
  lastName: z
    .string()
    .trim()
    .max(100, "Last name too long")
    .optional(),
  recaptchaToken: z.string().min(1, "reCAPTCHA token is required"),
  honeypot: z.string().max(0, "Bot detected").optional(),
});

export const leaderboardQuerySchema = z.object({
  userId: z.string().max(50).optional(),
});

// ──────────────────────────────────────────────
// 2. reCAPTCHA — Zorunlu doğrulama
// ──────────────────────────────────────────────

export async function validateRecaptcha(token: string): Promise<boolean> {
  return verifyRecaptchaToken(token);
}

// ──────────────────────────────────────────────
// 3. Email Hash Logging (KVKK/GDPR uyumlu)
//    Web Crypto API kullanır (Edge Runtime uyumlu)
// ──────────────────────────────────────────────

export async function hashEmail(email: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(email.toLowerCase().trim());
  const hashBuffer = await crypto.subtle.digest("SHA-256", data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, "0")).join("");
}

// ──────────────────────────────────────────────
// 4. Disposable Email Check (Risk-tabanlı)
// ──────────────────────────────────────────────

export function checkDisposableEmail(email: string): {
  isDisposable: boolean;
  risk: "high" | "medium" | "none";
} {
  const domain = email.split("@")[1]?.toLowerCase().trim() || "";
  const risk = getDisposableRisk(domain);
  return {
    isDisposable: risk !== "none",
    risk,
  };
}

// ──────────────────────────────────────────────
// 5. Client IP Extraction (Cloudflare-aware)
// ──────────────────────────────────────────────

/**
 * The client IP for rate limits and audit records.
 *
 * Only a header that our own edge sets can be trusted. Cloudflare headers
 * (`cf-ray`, `cf-connecting-ip`) are plain request headers unless the site is
 * really proxied by Cloudflare, so they count only when TRUST_CLOUDFLARE_IP=1
 * (K-013: kaifyai.org is served by Railway's edge directly).
 */
export function getClientIP(request: NextRequest): string {
  if (process.env.TRUST_CLOUDFLARE_IP === "1" && request.headers.get("cf-ray")) {
    return request.headers.get("cf-connecting-ip") || "unknown";
  }

  // Vercel and Railway set x-real-ip at their edge proxy (overwriting any
  // client-supplied value); do not trust client-supplied x-forwarded-for there.
  if (process.env.VERCEL || process.env.RAILWAY_ENVIRONMENT_NAME) {
    return request.headers.get("x-real-ip") || "unknown";
  }

  return (
    request.headers.get("x-real-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

// ──────────────────────────────────────────────
// 6. Body Size Limit (10KB)
// ──────────────────────────────────────────────

export const MAX_BODY_SIZE = 10 * 1024; // 10KB

export async function parseBodyWithLimit(
  request: NextRequest
): Promise<unknown | null> {
  const text = await request.text();
  if (text.length > MAX_BODY_SIZE) {
    logger.warn("[security] Body too large", {
      bytes: text.length,
      max: MAX_BODY_SIZE,
    });
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

// ──────────────────────────────────────────────
// 7. Origin/Referer Validation (Whitelist)
// ──────────────────────────────────────────────

export function isAllowedOrigin(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");

  // ALLOWED_ORIGINS env'den veya varsayılan whitelist
  const allowedOrigins = (
    process.env.ALLOWED_ORIGINS ||
    "https://kaify.org,https://www.kaify.org,https://kaifyai.org,https://www.kaifyai.org"
  )
    .split(",")
    .map((o) => o.trim())
    .filter(Boolean);

  // Static Capacitor bundles use a local, non-web origin. Authentication for
  // these requests is a Bearer token, not ambient cross-site cookies.
  allowedOrigins.push(
    "capacitor://localhost",
    "https://localhost",
    "http://localhost",
  );

  // Origin kontrolü (regex yok, includes ile tam eşleşme)
  if (origin && allowedOrigins.includes(origin)) {
    return true;
  }

  // Capacitor Android WebView origin is often https://localhost.
  if (isNativeShellOrigin(origin)) {
    return true;
  }
  // iOS WKWebView often omits Origin on public OTP POSTs; UA / X-Client-Version
  // still mark the Capacitor shell. Never treat a present foreign origin as native.
  if (!origin && isNativeWebViewRequest(request)) {
    return true;
  }
  if (referer) {
    try {
      if (isNativeShellOrigin(new URL(referer).origin)) {
        return true;
      }
    } catch {
      // Invalid URL
    }
  }

  // Referer fallback
  if (referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (allowedOrigins.includes(refererOrigin)) {
        return true;
      }
    } catch {
      // Invalid URL
    }
  }

  // Development ortamında localhost'a izin ver
  if (
    process.env.NODE_ENV === "development" &&
    (origin?.includes("localhost") || referer?.includes("localhost"))
  ) {
    return true;
  }

  return false;
}

// ──────────────────────────────────────────────
// 8. Bot Detection (User-Agent Heuristics)
// ──────────────────────────────────────────────

const BOT_USER_AGENTS = [
  "curl", "wget", "python-requests", "python-urllib", "go-http-client",
  "java/", "libwww-perl", "scrapy", "httpclient", "okhttp",
  "ruby", "php", "perl", "nikto", "nmap", "sqlmap",
  "zgrab", "masscan", "burpsuite", "postmanruntime",
];

export function isLikelyBot(request: NextRequest): boolean {
  const ua = (request.headers.get("user-agent") || "").toLowerCase();

  // Boş User-Agent → şüpheli
  if (!ua || ua.length < 10) return true;

  // Bilinen bot imzaları
  return BOT_USER_AGENTS.some((bot) => ua.includes(bot));
}

// ──────────────────────────────────────────────
// 9. Method Check
// ──────────────────────────────────────────────

export function allowMethods(
  request: NextRequest,
  methods: string[]
): NextResponse | null {
  if (!methods.includes(request.method)) {
    return new NextResponse(null, {
      status: 405,
      headers: { Allow: methods.join(", ") },
    });
  }
  return null;
}

// ──────────────────────────────────────────────
// 10. Standard API Error Response
// ──────────────────────────────────────────────

export function apiError(
  message: string,
  status: number = 400
): NextResponse {
  // İç detayları sızdırma — generic hata mesajı
  const publicMessage =
    status >= 500
      ? "An unexpected error occurred. Please try again later."
      : message;

  return NextResponse.json({ error: publicMessage }, { status });
}

// ──────────────────────────────────────────────
// 11. CSP Nonce Generator (Web Crypto API)
// ──────────────────────────────────────────────

export async function generateNonce(): Promise<string> {
  const buffer = new Uint8Array(16);
  crypto.getRandomValues(buffer);
  return btoa(String.fromCharCode(...buffer));
}
