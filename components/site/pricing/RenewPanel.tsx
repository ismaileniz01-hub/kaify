"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { hasPaidPlan, RENEW_PATH } from "@/lib/auth/post-auth-redirect";
import { fetchWebCheckoutProfile } from "@/lib/billing/web-checkout-profile";
import { useLang } from "../texts";

/** Sign-in that leads back to a purchase page. */
export const signInFor = (path: string) => `/login?next=${encodeURIComponent(path)}`;

/**
 * `/pricing?renew=1` (from "Renew subscription"): the member signs in first,
 * comes back here, and then picks a plan.
 */
export function RenewPanel() {
  const renew = useSearchParams().get("renew") === "1";
  const { t, lang } = useLang();
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "guest" | "ready" | "paid">("loading");

  useEffect(() => {
    if (!renew) return;
    let cancelled = false;
    void fetchWebCheckoutProfile().then((profile) => {
      if (!cancelled) setState(!profile ? "guest" : hasPaidPlan(profile) ? "paid" : "ready");
    });
    return () => {
      cancelled = true;
    };
  }, [renew]);

  // Again once the language has loaded: the text above changes height.
  useEffect(() => {
    if (renew) ref.current?.scrollIntoView({ block: "start", behavior: "instant" });
  }, [renew, lang]);

  if (!renew || state === "paid") return null;
  const ready = state === "ready";
  return (
    <div ref={ref} id="renew" className="s-renew" data-state={state} role="status">
      <div>
        <h2 className="s-h3">{t("login.kai.renew")}</h2>
        <p>{t(ready ? "pricing.renew.ready" : "pricing.renew.sign_in_first")}</p>
      </div>
      {state === "guest" && (
        <Link href={signInFor(RENEW_PATH)} className="s-btn">
          {t("pricing.renew.sign_in")}
        </Link>
      )}
    </div>
  );
}
