import { isProtectedProductPath } from "@/lib/seo/policy";

/** Why there is no member on screen: never signed in here, or just signed out. */
export type GuestReason = "no_session" | "signed_out";

/**
 * What a signed-in screen may show.
 * - content: the page (its own skeletons while the session loads)
 * - unreachable: the session could not be read and nothing is cached
 * - leaving: no member; on the way to sign-in
 */
export type SessionGateView = "content" | "unreachable" | "leaving";

export function sessionGateView(input: {
  pathname: string;
  isLoading: boolean;
  isAuthenticated: boolean;
  sessionError: boolean;
  guestReason: GuestReason | null;
  retrying: boolean;
}): SessionGateView {
  if (!isProtectedProductPath(input.pathname)) return "content";
  if (input.isAuthenticated) return "content";
  if (input.sessionError || input.retrying) return "unreachable";
  if (!input.isLoading && input.guestReason) return "leaving";
  return "content";
}

/** Whoever signed out picks the next page; this long before the gate does. */
export const SIGNED_OUT_FALLBACK_MS = 2_500;

export function loginPathFor(pathname: string, reason: GuestReason): string {
  return reason === "signed_out"
    ? "/login"
    : `/login?next=${encodeURIComponent(pathname)}`;
}
