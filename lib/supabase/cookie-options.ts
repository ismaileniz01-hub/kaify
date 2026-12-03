import { SESSION_MAX_AGE_DAYS } from "@/lib/auth/session-max-age";

/**
 * Attributes for the Supabase auth cookies, shared by every client (K-019).
 *
 * @supabase/ssr defaults to a 400-day cookie with no Secure flag. The cookie
 * cannot be HttpOnly (the browser client reads it), so the other attributes
 * matter: HTTPS only, Lax, and no longer than the app's own session cap.
 */
export function supabaseCookieOptions(): {
  path: string;
  sameSite: "lax";
  secure: boolean;
  maxAge: number;
} {
  const secure =
    typeof window !== "undefined"
      ? window.location.protocol === "https:"
      : process.env.NODE_ENV === "production";
  return {
    path: "/",
    sameSite: "lax",
    secure,
    maxAge: SESSION_MAX_AGE_DAYS * 24 * 60 * 60,
  };
}
