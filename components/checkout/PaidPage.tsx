"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowRight, Check, Clock } from "lucide-react";
import { useLang } from "@/lib/lang-context";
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
import { SingleOrderFrame } from "./SingleOrderFrame";
import styles from "./checkout.module.css";

type State = "checking" | "on" | "late" | "guest";

/** Pauses between two looks: close together at first, about a minute in all. */
const PAUSES = [1500, 1500, 2000, 2000, 3000, 3000, 4000, 5000, 6000, 8000, 10000, 12000];

const KAI: Partial<Record<SubscriptionTier, string>> = {
  trial: "/avatars/kai-level-1.webp",
  essential: "/avatars/kai-level-2.webp",
  pro: "/avatars/kai-level-3.webp",
  premium_max: "/avatars/kai-level-4.webp",
};

/** The plan in the address. Creem adds its own order numbers behind it. */
function boughtPlan(search: string): SubscriptionTier | undefined {
  const value = new URLSearchParams(search).get("plan")?.split("?")[0];
  return (Object.keys(KAI) as SubscriptionTier[]).find((tier) => tier === value);
}

async function look(bought?: SubscriptionTier): Promise<"on" | "off" | "guest"> {
  const { ApiClientError, apiGet } = await import("@/lib/api/client");
  try {
    const profile = await apiGet<ProfileDTO>("/api/profile");
    return hasPaidPlan(profile) && (!bought || profile.tier === bought) ? "on" : "off";
  } catch (error) {
    return error instanceof ApiClientError && error.code === "UNAUTHORIZED" ? "guest" : "off";
  }
}

const QUIET =
  "mt-3 flex min-h-12 w-full items-center justify-center rounded-2xl border border-white/12 px-5 text-sm font-semibold text-zinc-200 transition hover:border-purple-400/40 hover:text-white";

/**
 * Creem sends the buyer here. Its own message, which switches the plan on, can
 * come some seconds later, so this page looks until the plan is really on. It
 * never says "done" before that, and never leaves a buyer in front of the
 * price list, where they might pay twice.
 */
export function PaidPage() {
  const { t } = useLang();
  const [bought, setBought] = useState<SubscriptionTier>();
  const [state, setState] = useState<State>("checking");
  const [round, setRound] = useState(0);
  const [phone, setPhone] = useState(false);

  useEffect(() => {
    const plan = boughtPlan(window.location.search);
    setBought(plan);
    setPhone(/android|iphone|ipad|ipod/i.test(navigator.userAgent));

    let stopped = false;
    let timer: number | undefined;
    const turn = async (count: number) => {
      const found = await look(plan);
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
  }, [round]);

  const cta = `${styles.cta} mt-6 flex min-h-14 w-full items-center justify-center gap-2 px-5 text-base font-bold text-white`;

  return (
    <SingleOrderFrame kai={(bought && KAI[bought]) ?? "/avatars/kai-level-3.webp"} back={false}>
      <div className="text-center" data-state={state}>
        <span
          aria-hidden
          className={`mx-auto grid h-12 w-12 place-items-center rounded-full ${
            state === "on" ? "bg-emerald-500/15 text-emerald-300" : "bg-purple-500/15 text-purple-200"
          }`}
        >
          {state === "checking" ? (
            <span className={styles.spinner} />
          ) : state === "on" ? (
            <Check className="h-6 w-6" />
          ) : (
            <Clock className="h-6 w-6" />
          )}
        </span>
        <div role="status">
          <h1 className="mt-4 text-balance text-2xl font-bold leading-tight">{t(`checkout.done.${state}.title`)}</h1>
          <p className="mt-3 text-pretty text-sm leading-relaxed text-zinc-300">
            {t(`checkout.done.${state}.body`, { email: SUPPORT_EMAIL })}
          </p>
        </div>
      </div>
      {state === "on" ? (
        <>
          <Link href="/welcome" className={cta}>
            {t("checkout.done.on.cta")}
            <ArrowRight className={`${styles.ctaArrow} h-4 w-4 rtl:rotate-180`} aria-hidden />
          </Link>
          {phone ? (
            <button type="button" className={QUIET} onClick={openInstalledAppOrWebsite}>
              {t("checkout.done.on.app")}
            </button>
          ) : null}
          <Link href={MEMBERSHIP_PATH} className={QUIET}>
            {t("checkout.done.on.plan")}
          </Link>
        </>
      ) : null}
      {state === "late" ? (
        <>
          <button type="button" className={cta} onClick={() => setRound((count) => count + 1)}>
            {t("checkout.done.late.cta")}
          </button>
          <a href={`mailto:${SUPPORT_EMAIL}`} className={QUIET}>
            {t("checkout.done.late.support")}
          </a>
        </>
      ) : null}
      {state === "guest" ? (
        <Link
          href={`/login?next=${encodeURIComponent(bought ? checkoutDonePath(bought) : CHECKOUT_DONE_PATH)}`}
          className={cta}
        >
          {t("landing.nav.login")}
        </Link>
      ) : null}
    </SingleOrderFrame>
  );
}
