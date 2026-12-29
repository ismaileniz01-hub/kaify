"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useLang } from "@/components/site/texts";
import { ApiClientError, apiGet } from "@/lib/api/client";
import {
  CHECKOUT_DONE_PATH,
  checkoutDonePath,
  hasPaidPlan,
  MEMBERSHIP_PATH,
} from "@/lib/auth/post-auth-redirect";
import { openInstalledAppOrWebsite } from "@/lib/billing/native-web-checkout";
import { SUPPORT_EMAIL } from "@/lib/legal/constants";
import type { SubscriptionTier } from "@/lib/types/database.types";
import type { ProfileDTO } from "@/lib/types/domain.types";
import { CheckoutShell } from "./parts";

type State = "checking" | "on" | "late" | "guest";

/** Pauses between two looks: close together at first, about a minute in all. */
const PAUSES = [1500, 1500, 2000, 2000, 3000, 3000, 4000, 5000, 6000, 8000, 10000, 12000];

const TIERS: SubscriptionTier[] = ["trial", "essential", "pro", "premium_max"];

/** The plan in the address. Creem adds its order numbers behind it. */
function boughtPlan(value: string | null): SubscriptionTier | undefined {
  return TIERS.find((tier) => tier === value?.split("?")[0]);
}

async function look(bought?: SubscriptionTier): Promise<"on" | "off" | "guest"> {
  try {
    const profile = await apiGet<ProfileDTO>("/api/profile");
    return hasPaidPlan(profile) && (!bought || profile.tier === bought) ? "on" : "off";
  } catch (error) {
    return error instanceof ApiClientError && error.code === "UNAUTHORIZED" ? "guest" : "off";
  }
}

/**
 * Creem sends the buyer here. Its own message, which switches the plan on, can
 * come some seconds later, so this page looks until the plan is really on. It
 * never says "done" before that, and never leaves a buyer in front of the
 * price list, where they might pay twice.
 */
export function PaidPage() {
  const { t } = useLang();
  const bought = boughtPlan(useSearchParams().get("plan"));
  const [state, setState] = useState<State>("checking");
  const [round, setRound] = useState(0);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    setPhone(/android|iphone|ipad|ipod/i.test(navigator.userAgent));
  }, []);

  useEffect(() => {
    let stopped = false;
    let timer: number | undefined;
    const turn = async (count: number) => {
      const found = await look(bought);
      if (stopped) return;
      if (found !== "off") setState(found);
      else if (count >= PAUSES.length) setState("late");
      else timer = window.setTimeout(() => void turn(count + 1), PAUSES[count]);
    };
    setState("checking");
    void turn(0);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
    };
  }, [bought, round]);

  return (
    <CheckoutShell back={false}>
      <section className="s-done" data-state={state}>
        <img src="/site/team/kai-show.webp" width={480} height={475} alt="" decoding="async" />
        <div>
          <div aria-hidden className="s-line">
            {["alex", "maya", "leo", "kai"].map((coach) => (
              <i key={coach} data-coach={coach} />
            ))}
          </div>
          <div role="status">
            <h1 className="s-h1">{t(`checkout.done.${state}.title`)}</h1>
            <p className="s-lead">{t(`checkout.done.${state}.body`, { email: SUPPORT_EMAIL })}</p>
          </div>
          {state === "on" ? (
            <div className="s-done__go">
              <Link href="/welcome" className="s-btn">
                {t("checkout.done.on.cta")}
              </Link>
              <Link href={MEMBERSHIP_PATH} className="s-btn s-btn--quiet">
                {t("checkout.done.on.plan")}
              </Link>
              {phone ? (
                <button type="button" className="s-link" onClick={openInstalledAppOrWebsite}>
                  {t("checkout.done.on.app")}
                </button>
              ) : null}
            </div>
          ) : null}
          {state === "late" ? (
            <div className="s-done__go">
              <button type="button" className="s-btn" onClick={() => setRound((count) => count + 1)}>
                {t("checkout.done.late.cta")}
              </button>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="s-btn s-btn--quiet">
                {t("site.price.final.cta")}
              </a>
            </div>
          ) : null}
          {state === "guest" ? (
            <div className="s-done__go">
              <Link
                href={`/login?next=${encodeURIComponent(bought ? checkoutDonePath(bought) : CHECKOUT_DONE_PATH)}`}
                className="s-btn"
              >
                {t("landing.nav.login")}
              </Link>
            </div>
          ) : null}
        </div>
      </section>
    </CheckoutShell>
  );
}
