import { CANONICAL_APP_URL, NATIVE_URL_SCHEME } from "@/lib/app-url";
import { isPurchasePath } from "@/lib/auth/post-auth-redirect";
import { isNativePlatform } from "@/lib/native/platform";
import type { PlanId } from "@/lib/marketing/pricing-plans";

/** ADR 019 — checkout only on the public website. */
export const WEB_PRICING_URL = `${CANONICAL_APP_URL}/pricing`;
/** After website signup, land on pricing so the user picks a plan. */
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

/**
 * Full navigation so httpOnly auth cookies are sent on the pricing document.
 * `next`: the checkout of a plan picked before signing up, so nobody has to
 * choose twice. Anything that is not a purchase page is ignored.
 */
export async function redirectToWebCheckoutAfterSignup(next?: string): Promise<void> {
  if (typeof window === "undefined") return;
  if (await isNativePlatform()) {
    // Store builds must not open website checkout from the installed app.
    window.location.assign("/login");
    return;
  }
  window.location.assign(next && isPurchasePath(next) ? next : POST_SIGNUP_CHECKOUT_PATH);
}
