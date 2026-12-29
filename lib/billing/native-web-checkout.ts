import { CANONICAL_APP_URL, NATIVE_URL_SCHEME } from "@/lib/app-url";
import { isNativePlatform } from "@/lib/native/platform";
import { isPurchasePath } from "@/lib/auth/post-auth-redirect";
import { sanitizeAuthRedirect } from "@/lib/auth/safe-redirect";
import type { PlanId } from "@/lib/marketing/pricing-plans";

/** ADR 019 — checkout only on the public website. */
export const WEB_PRICING_URL = `${CANONICAL_APP_URL}/pricing`;
/** After website signup without a chosen plan: pricing, to pick one. */
export const POST_SIGNUP_CHECKOUT_PATH = "/pricing";
export const POST_SIGNUP_CHECKOUT_URL = `${CANONICAL_APP_URL}${POST_SIGNUP_CHECKOUT_PATH}`;
/** Website checkout return target for the installed app. */
export const NATIVE_CHECKOUT_RETURN_URL = `${NATIVE_URL_SCHEME}://login`;

/** Try the installed app, then continue in the website app if it did not open. */
export function openInstalledAppOrWebsite(): void {
  if (typeof window === "undefined") return;
  const started = Date.now();
  window.location.assign(NATIVE_CHECKOUT_RETURN_URL);
  window.setTimeout(() => {
    if (document.visibilityState === "visible" && Date.now() - started < 2500) {
      window.location.assign("/welcome");
    }
  }, 1200);
}

/** Web checkout runs in a browser, never inside the native app (store rules). */
export async function isWebCheckoutContext(): Promise<boolean> {
  return !(await isNativePlatform());
}

export function parseCheckoutPlanParam(
  raw: string | null | undefined,
): PlanId | null {
  if (raw === "essential" || raw === "pro" || raw === "premium") return raw;
  if (raw === "1" || raw === "true") return "pro";
  return null;
}

/** Where a new member pays: the plan they had chosen before signing up, else the price list. */
export function signupCheckoutPath(chosen?: string | null): string {
  const path = sanitizeAuthRedirect(chosen, POST_SIGNUP_CHECKOUT_PATH);
  return isPurchasePath(path) ? path : POST_SIGNUP_CHECKOUT_PATH;
}

/** Full navigation so httpOnly auth cookies are sent on the pricing document. */
export async function redirectToWebCheckoutAfterSignup(chosen?: string | null): Promise<void> {
  if (typeof window === "undefined") return;
  if (await isNativePlatform()) {
    // Store builds must not open website checkout from the installed app.
    window.location.assign("/login");
    return;
  }
  window.location.assign(signupCheckoutPath(chosen));
}
