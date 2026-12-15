"use client";

import { useLang } from "@/lib/lang-context";
import { formatDate, formatNumber } from "@/lib/i18n/format";
import type { UsageNodeDTO, UsageStatusDTO } from "@/lib/types/domain.types";

function Bar({ label, node, detail }: { label: string; node: UsageNodeDTO; detail: string }) {
  const { t, lang } = useLang();
  const pct = Math.min(100, Math.max(0, Math.round(node.percent)));
  const level = pct >= 100 ? "full" : pct >= 80 ? "near" : "ok";
  return (
    <div className="ub" data-level={level}>
      <div className="ub-head">
        <span>{label}</span>
        <span className="ub-pct">{t("limit.used", { percent: formatNumber(pct, lang) })}</span>
      </div>
      <div
        className="ub-track"
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
      >
        <i style={{ width: `${pct}%` }} />
      </div>
      <div className="ub-foot">
        <span>{detail}</span>
        <span>
          {t("limit.resets", {
            date: formatDate(node.resetsAt, lang, { day: "numeric", month: "long" }),
          })}
        </span>
      </div>
    </div>
  );
}

/** Chat tokens as a share of the week and month; photos as a count. */
export function UsageBars({ usage }: { usage: UsageStatusDTO }) {
  const { t, lang } = useLang();
  const count = (node: UsageNodeDTO) => `${formatNumber(node.used, lang)} / ${formatNumber(node.limit, lang)}`;
  const tokens = (node: UsageNodeDTO) =>
    formatNumber(
      node.limit,
      lang,
      // "1M" is clear everywhere; a short form of 250,000 is not.
      node.limit < 1_000_000 ? {} : { notation: "compact", maximumFractionDigits: 1 },
    );
  const week = usage.textWeek;
  return (
    <div className="ub-list">
      {week ? (
        <Bar label={t("limit.this_week")} node={week} detail={t("limit.tokens_week", { count: tokens(week) })} />
      ) : null}
      <Bar
        label={t(week ? "limit.this_month" : "usage.token_usage")}
        node={usage.textTokens}
        detail={t("limit.tokens_month", { count: tokens(usage.textTokens) })}
      />
      {week ? <p className="ub-note">{t("limit.week_rule")}</p> : null}
      <Bar label={t("usage.maya_photo")} node={usage.mayaPhoto} detail={count(usage.mayaPhoto)} />
      <Bar label={t("usage.leo_photo")} node={usage.leoPhoto} detail={count(usage.leoPhoto)} />
    </div>
  );
}
