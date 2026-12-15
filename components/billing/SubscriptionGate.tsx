"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  hasCanceledPlan,
  hasPaidPlan,
  LOGIN_REASON_EXPIRED,
  requiresActiveSubscription,
  unpaidHome,
} from "@/lib/auth/post-auth-redirect";
import { isNativePlatform } from "@/lib/native/platform";
import {
  looksLikeNativeWebView,
  returnToNativeLoginShell,
} from "@/lib/native/sign-out-native";
import { useSession } from "@/lib/session-context";

/**
 * Redirects authenticated users without a paid plan away from in-app routes.
 * Native: no pricing CTA — return to the local login shell.
 * Web: a member who canceled is signed out and told so on /login. Everyone
 * else stays signed in: a failed payment leads to /membership, never paid to
 * pricing.
 */
export function SubscriptionGate() {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isLoading, profile, signOut } = useSession();

  useEffect(() => {
    if (isLoading || !isAuthenticated || !profile) return;
    if (!requiresActiveSubscription(pathname)) return;
    if (hasPaidPlan(profile)) return;
    void (async () => {
      const native = (await isNativePlatform()) || looksLikeNativeWebView();
      if (native) {
        await signOut();
        await returnToNativeLoginShell();
        return;
      }
      if (hasCanceledPlan(profile)) {
        await signOut();
        router.replace(`/login?reason=${LOGIN_REASON_EXPIRED}`);
        return;
      }
      router.replace(unpaidHome(profile));
    })();
  }, [isAuthenticated, isLoading, pathname, profile, router, signOut]);

  return null;
}
