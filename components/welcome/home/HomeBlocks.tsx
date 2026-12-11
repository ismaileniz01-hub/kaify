"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ArrowRight, ChevronRight, Flame } from "lucide-react";
import { Figure } from "@/components/app-ui/Figure";
import { Ring } from "@/components/app-ui/Ring";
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
import type { HomeTodayDTO } from "@/lib/home/today";
import { share, type ChecklistKind, type WeekDot } from "@/lib/home/home-day";
import { TodayChecklist, WeekStrip, type CoachInboxLine } from "@/components/welcome/home/HomeExtras";

const JOB_CHECK: Partial<Record<TodayJob["kind"], ChecklistKind>> = {
  check_in: "check_in",
  log_meal: "meal",
  log_workout: "workout",
  log_water: "water",
};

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
export function TodayJobCard({
  job,
  onSetGoals,
  checklist,
}: {
  job: TodayJob;
  onSetGoals: () => void;
  checklist?: { kind: ChecklistKind; done: boolean }[];
}) {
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
      {checklist ? <TodayChecklist items={checklist} current={JOB_CHECK[job.kind] ?? null} /> : null}
    </section>
  );
}

const RING_COLORS = {
  calories: ["#3ddc97", "#5ee8c0"],
  protein: ["#ff6b8a", "#ff9aae"],
  water: ["#5aa9ff", "#8cc6ff"],
  workouts: ["#ff8a3d", "#ffb37a"],
} as const;

/**
 * Today's pulse: nested rings for calories, protein, water and training
 * (one calorie ring until today's numbers are known), steps and streak
 * beside them, a legend and the last seven days below.
 */
export function TodayFigures({
  stats,
  steps,
  today,
  week,
  weekWorkouts,
  flameBurst = 0,
}: {
  stats: HomeDTO["stats"] | null;
  steps: number | null;
  today?: HomeTodayDTO | null;
  week?: WeekDot[];
  /** Workouts so far this week; the training ring counts against the weekly target. */
  weekWorkouts?: number;
  /** Goes up after a check-in, to make the flame jump. */
  flameBurst?: number;
}) {
  const { t, lang } = useLang();
  const whole = (n: number) => formatNumber(Math.round(n), lang);
  const tenths = (n: number) => formatNumber(n, lang, { maximumFractionDigits: 1 });
  const goal = stats?.goalPercent ?? null;
  const stepCount = steps ?? stats?.steps ?? null;
  const streak = stats?.streak ?? null;
  const legend = today
    ? [
        { key: "calories", label: t("analytics.calories"), value: `${whole(today.calories)} / ${whole(today.calorieGoal)}`, unit: "kcal", share: share(today.calories, today.calorieGoal) },
        { key: "protein", label: t("analytics.protein"), value: `${whole(today.proteinG)} / ${whole(today.proteinGoalG)}`, unit: "g", share: share(today.proteinG, today.proteinGoalG) },
        { key: "water", label: t("analytics.water"), value: `${tenths(today.waterLiters)} / ${tenths(today.waterGoalLiters)}`, unit: "L", share: share(today.waterLiters, today.waterGoalLiters) },
        { key: "workouts", label: t("analytics.workouts_week"), value: `${whole(weekWorkouts ?? today.workouts)} / ${whole(today.workoutsTarget)}`, unit: "", share: share(weekWorkouts ?? today.workouts, today.workoutsTarget) },
      ] as const
    : null;
  const tracks = legend
    ? legend.map((row) => ({ value: row.share, colors: [...RING_COLORS[row.key]] as [string, string], label: row.label }))
    : [{ value: goal == null ? null : goal / 100, colors: ["#3ddc97", "#5ee8c0"] as [string, string] }];

  return (
    <section className="ink-panel hm-pulse hm-pulse--rich ink-enter" style={{ "--i": 2 } as CSSProperties} aria-label={t("home.goal")}>
      <div className="hm-pulse__top">
      <Ring
        size={legend ? 148 : 128}
        stroke={legend ? 8 : 13}
        gap={legend ? 3 : 4}
        delayMs={420}
        tracks={tracks}
      >
        <Figure value={goal} format={whole} size={legend ? "md" : "lg"} unit="%" />
        {legend ? null : <span className="ink-meta mt-1">{t("home.goal")}</span>}
      </Ring>
      <dl className="hm-pulse__stats">
        <div className="hm-pulse__stat" data-coach="alex">
          <dt className="ink-meta an-tag">
            <span className="ink-dot" data-coach="alex" />
            {t("analytics.steps")}
          </dt>
          <dd>
            <Figure value={stepCount} format={whole} size="lg" />
          </dd>
        </div>
        <div className="hm-pulse__stat" data-coach="kai">
          <dt className="ink-meta an-tag">
            <Flame key={flameBurst} className={`hm-pulse__flame${flameBurst ? " hm-pulse__flame--burst" : ""}`} aria-hidden />
            {t("nav.streak")}
          </dt>
          <dd>
            <Figure value={streak} format={whole} size="lg" unit={t("home.day")} />
          </dd>
        </div>
      </dl>
      </div>
      {legend ? (
        <dl className="hm-legend">
          {legend.map((row, i) => (
            <div key={row.key} className="hm-legend__row" data-ring={row.key} style={{ "--i": i } as CSSProperties}>
              <dt className="ink-meta">
                <span className="hm-legend__swatch" aria-hidden />
                {row.label}
              </dt>
              <dd>
                {row.value}
                {row.unit ? <span className="hm-legend__unit"> {row.unit}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      {week ? <WeekStrip dots={week} /> : null}
    </section>
  );
}

/** The four coaches with their newest line; the portrait carries into the chat header. */
export function CoachRow({ lines = {} }: { lines?: Partial<Record<string, CoachInboxLine>> }) {
  const { t } = useLang();
  const { avatar: kaiAvatar } = useKai();

  return (
    <section className="hm-coaches ink-enter" style={{ "--i": 3 } as CSSProperties} aria-labelledby="hm-coaches-title">
      <h2 id="hm-coaches-title" className="ink-kicker hm-section-title">
        {t("welcome.messages.sub")}
      </h2>
      <ul className="hm-coaches__list">
        {CONTACT_LIST.map((id) => {
          const coach = CONTACTS[id];
          const src = id === "kai" ? kaiAvatar : coach.avatar;
          const line = lines[id];
          const unread = (line?.unread ?? 0) > 0;
          return (
            <li key={id}>
              <Link
                href={`/chat/${id}`}
                prefetch
                className="hm-coach ink-press"
                data-coach={id}
                data-unread={unread || undefined}
                onClick={() => void hapticSelection()}
              >
                <span
                  className="contact-avatar hm-coach__portrait"
                  style={{ viewTransitionName: coachAvatarTransitionName(id) } as CSSProperties}
                >
                  <PremiumImage src={publicAssetUrl(src)} alt="" width={64} height={64} sizes="64px" className="hm-coach__img" />
                </span>
                {unread ? (
                  <span className="hm-coach__badge">
                    <span className="sr-only">{t("notif.panel.unread", { count: line?.unread ?? 0 })}</span>
                  </span>
                ) : null}
                <span className="hm-coach__name">{coach.name}</span>
                {line?.preview ? (
                  <span className="hm-coach__role hm-coach__line">{line.preview}</span>
                ) : (
                  <span className="hm-coach__role">{t(coach.roleKey)}</span>
                )}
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
