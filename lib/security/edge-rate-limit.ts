import type { NextRequest } from "next/server";
import { isMarketingPath } from "@/lib/seo/policy";
import type { RateLimitCheck } from "@/lib/rate-limit";

/**
 * Edge limits (middleware). A visitor without a session is counted per
 * address. A request that carries a session is counted per session, so members
 * on one gym or carrier network do not use up each other's allowance. The
 * session is not verified here, so the address keeps a wide ceiling as well:
 * made-up cookies cannot buy unlimited traffic.
 */
const MINUTE = 60 * 1000;

const OWN_LIMIT = {
  api: { requests: 400, windowMs: MINUTE },
  page: { requests: 300, windowMs: MINUTE },
  /** Client-side navigation and link prefetches: several per screen. */
  soft: { requests: 900, windowMs: MINUTE },
  health: { requests: 10, windowMs: MINUTE },
  marketing: { requests: 600, windowMs: MINUTE },
} as const;

const SHARED_ADDRESS_LIMIT = {
  api: { requests: 3000, windowMs: MINUTE },
  page: { requests: 1500, windowMs: MINUTE },
  soft: { requests: 6000, windowMs: MINUTE },
  marketing: { requests: 3000, windowMs: MINUTE },
} as const;

export type EdgeBucket = keyof typeof OWN_LIMIT;

export function edgeBucket(request: NextRequest): EdgeBucket {
  const { pathname } = request.nextUrl;
  if (pathname === "/api/health") return "health";
  if (pathname.startsWith("/api/")) return "api";
  if (isMarketingPath(pathname)) return "marketing";
  // Next.js strips its own prefetch headers before middleware runs; a page the
  // browser opens asks for HTML, a client-side navigation does not.
  return (request.headers.get("accept") ?? "").includes("text/html") ? "page" : "soft";
}

function sessionCredential(request: NextRequest): string {
  const bearer = request.headers.get("authorization");
  if (bearer?.startsWith("Bearer ") && bearer.length > 40) return bearer;
  const parts = request.cookies
    .getAll()
    .filter(
      (c) =>
        (c.name.startsWith("sb-") && c.name.includes("auth-token")) ||
        c.name === "kaify_native_bearer",
    )
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((c) => c.value)
    .join("");
  return parts.length > 40 ? parts : "";
}

async function shortHash(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest).slice(0, 12), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** The counters one request uses up; it passes only when all of them allow it. */
export async function edgeRateLimitChecks(
  request: NextRequest,
  ip: string,
): Promise<{ bucket: EdgeBucket; checks: RateLimitCheck[] }> {
  const bucket = edgeBucket(request);
  const credential = bucket === "health" ? "" : sessionCredential(request);
  if (bucket === "health" || !credential) {
    return { bucket, checks: [{ key: `${bucket}:${ip}`, config: OWN_LIMIT[bucket] }] };
  }
  return {
    bucket,
    checks: [
      { key: `${bucket}:s:${await shortHash(credential)}`, config: OWN_LIMIT[bucket] },
      { key: `${bucket}:net:${ip}`, config: SHARED_ADDRESS_LIMIT[bucket] },
    ],
  };
}
