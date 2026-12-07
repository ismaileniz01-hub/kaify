"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { Figure } from "@/components/app-ui/Figure";
import { PremiumImage } from "@/components/ui/PremiumImage";
import type { TodayJob } from "@/lib/activation/today-job";
import { CONTACTS, CONTACT_LIST, type ContactId } from "@/lib/contacts";
import { formatNumber } from "@/lib/i18n/format";
import { useKai } from "@/lib/kai-context";
import { useLang } from "@/lib/lang-context";
import { coachAvatarTransitionName } from "@/lib/motion/shared-element";
import { hapticSelection } from "@/lib/native/haptics";
import { publicAssetUrl } from "@/lib/public-asset-url";
import type { HomeDTO } from "@/lib/services/home.service";

/** Which coach owns each kind of daily job (drives the coach dot). */
const JOB_COACH: Record<TodayJob["kind"], ContactId> = {
  check_in: "kai",
  set_goals: "leo",
  log_meal: "maya",
  log_workout: "alex",
  log_water: "maya",
  continue: "kai",
};

/** The one thing worth doing next today. */
export function TodayJobCard({ job, onSetGoals }: { job: TodayJob; onSetGoals: () => void }) {
  const { t } = useLang();
  const coach = JOB_COACH[job.kind] ?? "kai";
  const cta = (
    <>
      {t(job.ctaKey)}
      <ArrowRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
    </>
  );

  return (
    <section className="ink-panel hm-job ink-enter" style={{ "--i": 1 } as CSSProperties} aria-labelledby="hm-job-title">
      <p className="ink-label an-tag">
        <span className="ink-dot" data-coach={coach} />
        {t("home.today_job.label")}
      </p>
      <h2 id="hm-job-title" className="hm-job__title">
        {t(job.titleKey)}
      </h2>
      <p className="hm-job__body">{t(job.bodyKey)}</p>
      {job.kind === "set_goals" ? (
        <button type="button" className="ink-button ink-button--primary hm-job__cta" onClick={onSetGoals}>
          {cta}
        </button>
      ) : (
        <Link
          href={job.href}
          prefetch
          className="ink-button ink-button--primary hm-job__cta"
          onClick={() => void hapticSelection()}
        >
          {cta}
        </Link>
      )}
    </section>
  );
}

/** Steps, streak and goal for today, set like a watch face. */
export function TodayFigures({ stats, steps }: { stats: HomeDTO["stats"] | null; steps: number | null }) {
  const { t, lang } = useLang();
  const whole = (n: number) => formatNumber(Math.round(n), lang);
  const items = [
    { key: "steps", coach: "alex", label: t("analytics.steps"), value: steps ?? stats?.steps ?? null, unit: undefined },
    { key: "streak", coach: "kai", label: t("nav.streak"), value: stats?.streak ?? null, unit: t("home.day") },
    { key: "goal", coach: "maya", label: t("home.goal"), value: stats?.goalPercent ?? null, unit: "%" },
  ];

  return (
    <dl className="hm-figures ink-enter" style={{ "--i": 2 } as CSSProperties}>
      {items.map((item) => (
        <div key={item.key} className="hm-figures__item">
          <dt className="ink-meta an-tag">
            <span className="ink-dot" data-coach={item.coach} />
            {item.label}
          </dt>
          <dd>
            <Figure value={item.value} format={whole} size="md" unit={item.unit} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

/** The four coaches; the portrait carries into the chat header. */
export function CoachRow() {
  const { t } = useLang();
  const { avatar: kaiAvatar } = useKai();

  return (
    <section className="hm-coaches ink-enter" style={{ "--i": 3 } as CSSProperties} aria-labelledby="hm-coaches-title">
      <h2 id="hm-coaches-title" className="ink-heading hm-section-title">
        {t("welcome.messages.sub")}
      </h2>
      <ul className="hm-coaches__list">
        {CONTACT_LIST.map((id) => {
          const coach = CONTACTS[id];
          const src = id === "kai" ? kaiAvatar : coach.avatar;
          return (
            <li key={id}>
              <Link
                href={`/chat/${id}`}
                prefetch
                className="hm-coach ink-press"
                data-coach={id}
                onClick={() => void hapticSelection()}
              >
                <span
                  className="contact-avatar hm-coach__portrait"
                  style={{ viewTransitionName: coachAvatarTransitionName(id) } as CSSProperties}
                >
                  <PremiumImage src={publicAssetUrl(src)} alt="" width={64} height={64} sizes="64px" className="hm-coach__img" />
                </span>
                <span className="hm-coach__name">{coach.name}</span>
                <span className="hm-coach__role">{t(coach.roleKey)}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** Quiet links to places the dock does not cover. */
export function HomeLinks({ links }: { links: { href: string; title: string; sub: string }[] }) {
  return (
    <nav className="ink-panel hm-links ink-enter" style={{ "--i": 5 } as CSSProperties}>
      {links.map((link) => (
        <Link key={link.href} href={link.href} prefetch className="ink-row hm-links__row" onClick={() => void hapticSelection()}>
          <span className="hm-links__text">
            <span className="hm-links__title">{link.title}</span>
            <span className="ink-meta">{link.sub}</span>
          </span>
          <ChevronRight className="h-4 w-4 rtl:rotate-180" aria-hidden />
        </Link>
      ))}
    </nav>
  );
}
