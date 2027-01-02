"use client";

import { AccountSkeleton } from "@/components/account/AccountSkeleton";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { StepUpChallenge } from "@/components/auth/StepUpChallenge";
import { useBillingPortal } from "@/components/billing/useBillingPortal";
import { LandingFooter } from "@/components/landing/LandingFooter";
import { LandingNav } from "@/components/landing/LandingNav";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { SettingsPage } from "@/components/settings/SettingsKit";
import { UsageBars } from "@/components/usage/UsageBars";
import { useUsage } from "@/components/usage/use-usage";
import { hasPaidPlan, MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { formatCurrency, formatDate, singleStop } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { PRICING_PLANS, type PlanId } from "@/lib/marketing/pricing-plans";
import { useNativeApp } from "@/lib/native/platform";
import { useSession } from "@/lib/session-context";
import { PlanPicker, planPrice } from "./PlanPicker";
import { useMembership } from "./use-membership";

const rank = (id: PlanId | null) => PRICING_PLANS.findIndex((plan) => plan.id === id);

export function MembershipPage() {
  const router = useRouter();
  const { t, lang } = useLang();
  const { isAuthenticated, isLoading, profile, refreshSession } = useSession();
  // Store rules: the installed app shows the plan and usage, never prices or
  // payment actions (ADR 019). Unknown counts as installed until it is known.
  const web = useNativeApp() === false;
  const { usage, refresh: refreshUsage } = useUsage();
  const membership = useMembership(isAuthenticated);
  const { plan, payments, busy, error, stepUpFor, changePlan, setRenewal } = membership;
  const portal = useBillingPortal();
  const [cancelOpen, setCancelOpen] = useState(false);
  const [pick, setPick] = useState<PlanId | null>(null);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    if (!isLoading && !isAuthenticated) router.replace(`/login?next=${MEMBERSHIP_PATH}`);
  }, [isAuthenticated, isLoading, router]);

  // The links to #plans arrive before the plans are drawn.
  // A plan set to end must be kept first: Creem moves only renewing plans.
  const canPick = Boolean(web && plan?.manageable && !plan.lifetime && plan.scheduledChange !== "cancel");
  useEffect(() => {
    if (canPick && window.location.hash === "#plans") {
      document.getElementById("plans")?.scrollIntoView();
    }
  }, [canPick]);

  const longDate = (iso: string | null) =>
    iso ? formatDate(iso, lang, { day: "numeric", month: "long", year: "numeric" }) : "";
  const dated = (key: string, iso: string | null, params?: Record<string, string>) =>
    singleStop(t(key, { date: longDate(iso), ...params }));
  const planName = (id: PlanId) => PRICING_PLANS.find((p) => p.id === id)?.name ?? id;

  const confirmChange = async (planId: PlanId) => {
    const accepted = await changePlan(planId);
    setPick(null);
    if (!accepted) return;
    setChanged(true);
    // Creem confirms by webhook a moment later; pick the new plan up then.
    window.setTimeout(() => {
      void membership.load();
      void membership.loadPayments();
      void refreshUsage();
      void refreshSession();
    }, 5_000);
  };

  if (!isAuthenticated || (!plan && !membership.loadFailed)) {
    return (
      <div className="phone-shell analytics-gradient flex min-h-screen flex-col px-4 pb-8 pt-14">
        <AccountSkeleton />
        <p className="sr-only">{t("common.loading")}</p>
      </div>
    );
  }

  const ending = plan?.scheduledChange === "cancel";
  const interval = plan?.interval ?? "monthly";
  const line = !plan
    ? ""
    : plan.paymentIssue
      ? t("membership.issue_body")
      : ending
        ? dated("membership.ends", plan.endsAt)
        : plan.renewsAt
          ? dated("membership.renews", plan.renewsAt)
          : plan.lifetime
            ? t("membership.lifetime")
            : plan.paid
              ? ""
              : t("membership.no_plan");

  const body = (
    <>
      {error || portal.portalError ? (
        <InlineAlert variant="error" message={error ?? portal.portalError ?? ""} />
      ) : null}
      {changed ? <InlineAlert variant="success" message={t("membership.switch_done")} /> : null}

      {!plan ? (
        <section className="mb-card">
          <p>{t("errors.NETWORK")}</p>
          <button type="button" className="account-btn account-btn--primary" onClick={() => void membership.load()}>
            {t("common.retry")}
          </button>
        </section>
      ) : (
        <section
          className="mb-card mb-summary"
          data-state={plan.paymentIssue ? "issue" : ending ? "ending" : "ok"}
        >
          <div className="min-w-0">
            <h2>{plan.paymentIssue ? t("membership.issue_title") : plan.planLabel}</h2>
            {web && plan.planId && plan.interval && !plan.lifetime ? (
              <p className="mb-price">
                <b>{formatCurrency(planPrice(plan.planId, interval), lang)}</b>{" "}
                <span>{t(interval === "yearly" ? "checkout.per_year" : "checkout.per_month")}</span>
              </p>
            ) : null}
            {line ? <p className="mb-line">{line}</p> : null}
          </div>
          {web ? (
            <div className="mb-actions">
              {plan.paymentIssue ? (
                <button
                  type="button"
                  className="account-btn account-btn--primary"
                  disabled={portal.portalLoading}
                  onClick={() => void portal.openPortal()}
                >
                  {t("membership.update_card")}
                </button>
              ) : ending ? (
                <button
                  type="button"
                  className="account-btn account-btn--primary"
                  disabled={busy}
                  onClick={() => void setRenewal("resume")}
                >
                  {t("membership.keep")}
                </button>
              ) : plan.manageable ? (
                <button
                  type="button"
                  className="account-btn account-btn--ghost"
                  disabled={busy}
                  onClick={() => setCancelOpen(true)}
                >
                  {t("membership.cancel")}
                </button>
              ) : !plan.paid ? (
                <Link href="/pricing" className="account-btn account-btn--primary">
                  {t("myaccount.choose_plan")}
                </Link>
              ) : null}
            </div>
          ) : (
            <p className="mb-line">{t("myaccount.billing_on_website")}</p>
          )}
        </section>
      )}

      {usage?.tier ? (
        <section className="mb-card">
          <h2>{t("usage.title")}</h2>
          <UsageBars usage={usage} />
        </section>
      ) : null}

      {canPick && plan ? (
        <section className="mb-card" id="plans">
          <h2>{t("membership.change_title")}</h2>
          <PlanPicker current={plan.planId} interval={interval} disabled={busy} onPick={setPick} />
        </section>
      ) : null}

      {stepUpFor || portal.needsStepUp ? (
        <StepUpChallenge
          key={stepUpFor ?? "portal"}
          onCancel={() => {
            membership.cancelStepUp();
            portal.setNeedsStepUp(false);
          }}
          onVerified={() => {
            if (stepUpFor) void confirmChange(stepUpFor);
            else {
              portal.setNeedsStepUp(false);
              void portal.openPortal();
            }
          }}
        />
      ) : null}

      {web && plan && payments && (payments.length > 0 || plan.manageable) ? (
        <section className="mb-card">
          <div className="mb-row-head">
            <h2>{t("membership.payments")}</h2>
            <button
              type="button"
              className="mb-link"
              disabled={portal.portalLoading}
              onClick={() => void portal.openPortal()}
            >
              {t("membership.invoices")}
            </button>
          </div>
          {payments.length > 0 ? (
            <ul className="mb-payments">
              {payments.map((payment) => (
                <li key={payment.id}>
                  <span>{longDate(payment.date)}</span>
                  <span data-status={payment.status}>{t(`membership.payment_${payment.status}`)}</span>
                  <b>{formatCurrency(payment.amount, lang, payment.currency)}</b>
                </li>
              ))}
            </ul>
          ) : null}
        </section>
      ) : null}
    </>
  );

  const dialogs = (
    <>
      <MotionDialog open={cancelOpen} onClose={() => setCancelOpen(false)} labelledBy="mb-cancel-title">
        <div className="mb-dialog">
          <h2 id="mb-cancel-title">{t("membership.cancel_title")}</h2>
          <p>{dated("membership.cancel_body", plan?.renewsAt ?? null)}</p>
          <button type="button" className="account-btn account-btn--primary" onClick={() => setCancelOpen(false)}>
            {t("membership.keep")}
          </button>
          <button
            type="button"
            className="account-btn account-btn--ghost"
            disabled={busy}
            onClick={() => void setRenewal("cancel").then(() => setCancelOpen(false))}
          >
            {t("membership.cancel")}
          </button>
        </div>
      </MotionDialog>

      <MotionDialog open={pick !== null} onClose={() => setPick(null)} labelledBy="mb-switch-title">
        {pick ? (
          <div className="mb-dialog">
            <h2 id="mb-switch-title">{t("membership.switch", { plan: planName(pick) })}</h2>
            <p>{t(rank(pick) > rank(plan?.planId ?? null) ? "membership.switch_up" : "membership.switch_down")}</p>
            <p>
              {dated("membership.switch_price", plan?.renewsAt ?? null, {
                price: formatCurrency(planPrice(pick, interval), lang),
              })}{" "}
              {t("checkout.tax_note")}
            </p>
            <button
              type="button"
              className="account-btn account-btn--primary"
              disabled={busy}
              onClick={() => void confirmChange(pick)}
            >
              {t("membership.switch", { plan: planName(pick) })}
            </button>
            <button type="button" className="account-btn account-btn--ghost" onClick={() => setPick(null)}>
              {t("common.cancel")}
            </button>
          </div>
        ) : null}
      </MotionDialog>
    </>
  );

  // Members, and everyone in the installed app, stay inside the app: this is a
  // settings screen. Only a website visitor whose payment failed gets the site's
  // frame, because the app itself is closed to them and the menu signs them out.
  if (!web || hasPaidPlan(profile)) {
    return (
      <>
        <SettingsPage title={t("membership.title")}>{body}</SettingsPage>
        {dialogs}
      </>
    );
  }
  return (
    <div className="landing-site">
      <LandingNav pricingPage accountPage />
      <main className="mb landing-container">
        <h1 className="landing-hero-title">{t("membership.title")}</h1>
        {body}
      </main>
      <LandingFooter />
      {dialogs}
    </div>
  );
}
