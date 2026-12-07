"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { apiGet } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { formatTierLabel } from "@/lib/billing/tier-labels";
import { useNativeApp } from "@/lib/native/platform";
import { useBillingPortal } from "@/components/billing/useBillingPortal";
import { StepUpChallenge } from "@/components/auth/StepUpChallenge";
import { InlineAlert } from "@/components/InlineAlert";
import type { UsageStatusDTO } from "@/lib/types/domain.types";

function UsageBar({
  label,
  percent,
  used,
  limit,
  warning,
  warningLabel,
  showCounts = true,
}: {
  label: string;
  percent: number;
  used: number;
  limit: number;
  warning?: string | null;
  warningLabel?: string;
  /** Token usage is a percentage. Photo quotas still show the count. */
  showCounts?: boolean;
}) {
  const { t, lang } = useLang();
  const pct = Math.min(100, Math.max(0, Math.round(percent)));
  const color =
    pct >= 100 ? "bg-[var(--bad)]" : pct >= 80 ? "bg-[var(--warn)]" : "bg-[var(--fg-2)]";

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
        <span className="min-w-0 text-[var(--fg-2)]">{label}</span>
        <span className="st-mono shrink-0 text-[var(--fg-1)]">{pct}%</span>
      </div>
      {showCounts ? (
        <p className="ink-meta mb-1">
          {t("usage.used_of", {
            used: formatNumber(used, lang),
            limit: formatNumber(limit, lang),
          })}
        </p>
      ) : null}
      <div
        className="h-1 overflow-hidden rounded-full bg-[var(--ink-3)]"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(pct)}
        aria-valuetext={showCounts ? `${formatNumber(used, lang)} / ${formatNumber(limit, lang)}` : `${pct}%`}
      >
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      {warning && warningLabel && (
        <p className="ink-meta mt-1 text-[var(--warn)]">{warningLabel}</p>
      )}
    </div>
  );
}

export function UsageQuotaSection() {
  const { t } = useLang();
  const native = useNativeApp();
  const [usage, setUsage] = useState<UsageStatusDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const {
    openPortal,
    portalLoading,
    needsStepUp,
    setNeedsStepUp,
    portalError,
  } = useBillingPortal();

  useEffect(() => {
    void apiGet<UsageStatusDTO>("/api/usage")
      .then(setUsage)
      .catch(() => setUsage(null))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <section className="st-section">
        <div className="ink-skeleton h-24" aria-hidden />
      </section>
    );
  }

  if (!usage) return null;

  const hasPlan = Boolean(usage.tier);
  const showUpgrade = !usage.tier || usage.tier === "essential";

  return (
    <section className="st-section">
      <h2 className="ink-label st-group-title">
        {t("usage.title")}
      </h2>
      <div className="ink-panel st-card space-y-3">
        <p className="ink-meta">
          {t("usage.plan")}:{" "}
          <span className="font-medium text-[var(--fg-1)]">{formatTierLabel(usage.tier)}</span>
        </p>
        <UsageBar
          label={t("usage.token_usage")}
          percent={usage.textTokens.percent}
          used={usage.textTokens.used}
          limit={usage.textTokens.limit}
          showCounts={false}
          warning={usage.textTokens.warning}
          warningLabel={
            usage.textTokens.warning === "LIMIT_100"
              ? t("chat.quota.warning_100")
              : usage.textTokens.warning === "LIMIT_80"
                ? t("chat.quota.warning_80")
                : undefined
          }
        />
        <UsageBar
          label={t("usage.maya_photo")}
          percent={usage.mayaPhoto.percent}
          used={usage.mayaPhoto.used}
          limit={usage.mayaPhoto.limit}
          warning={usage.mayaPhoto.warning}
          warningLabel={
            usage.mayaPhoto.warning === "LIMIT_100"
              ? t("chat.quota.warning_100")
              : usage.mayaPhoto.warning === "LIMIT_80"
                ? t("chat.quota.warning_80")
                : undefined
          }
        />
        <UsageBar
          label={t("usage.leo_photo")}
          percent={usage.leoPhoto.percent}
          used={usage.leoPhoto.used}
          limit={usage.leoPhoto.limit}
          warning={usage.leoPhoto.warning}
          warningLabel={
            usage.leoPhoto.warning === "LIMIT_100"
              ? t("chat.quota.warning_100")
              : usage.leoPhoto.warning === "LIMIT_80"
                ? t("chat.quota.warning_80")
                : undefined
          }
        />
        {showUpgrade && (
          <div className="border-t border-[var(--ink-line)] pt-3">
            <p className="ink-meta">
              {native ? t("usage.manage_on_website") : t("usage.upgrade_hint")}
            </p>
            {!native && hasPlan ? (
              <button
                type="button"
                onClick={() => void openPortal()}
                disabled={portalLoading}
                className="st-action mt-2 inline-flex disabled:opacity-50"
              >
                {portalLoading ? t("profile.saving") : t("usage.upgrade")}
              </button>
            ) : null}
            {!native && !hasPlan ? (
              <Link
                href="/pricing"
                className="st-action mt-2 inline-flex"
              >
                {t("usage.upgrade")}
              </Link>
            ) : null}
            {!native && portalError ? (
              <div className="mt-2">
                <InlineAlert variant="error" message={portalError} />
              </div>
            ) : null}
            {!native && needsStepUp ? (
              <div className="mt-3">
                <StepUpChallenge
                  onCancel={() => setNeedsStepUp(false)}
                  onVerified={() => {
                    setNeedsStepUp(false);
                    void openPortal();
                  }}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}
