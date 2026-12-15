"use client";

import Link from "next/link";
import { UsageBars } from "@/components/usage/UsageBars";
import { useUsage } from "@/components/usage/use-usage";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { formatTierLabel } from "@/lib/billing/tier-labels";
import { useLang } from "@/lib/lang-context";

export function UsageQuotaSection() {
  const { t } = useLang();
  const { usage, loading } = useUsage();

  if (loading) {
    return (
      <section className="st-section">
        <div className="ink-skeleton h-24" aria-hidden />
      </section>
    );
  }
  if (!usage) return null;

  return (
    <section className="st-section">
      <h2 className="ink-label st-group-title">{t("usage.title")}</h2>
      <div className="ink-panel st-card space-y-4">
        <div className="flex items-center justify-between gap-3">
          <p className="ink-meta">
            {t("usage.plan")}:{" "}
            <span className="font-medium text-[var(--fg-1)]">{formatTierLabel(usage.tier)}</span>
          </p>
          <Link href={MEMBERSHIP_PATH} className="st-action">
            {t("membership.title")}
          </Link>
        </div>
        {usage.tier ? <UsageBars usage={usage} /> : null}
      </div>
    </section>
  );
}
