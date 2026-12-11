"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type CSSProperties, type MouseEvent } from "react";
import { Camera, Check, Droplet, Dumbbell } from "lucide-react";
import { apiGet } from "@/lib/api/client";
import { setChatDraft } from "@/lib/chat/alex-draft";
import { splitReplyQuote } from "@/lib/chat/reply-quote";
import type { ContactId } from "@/lib/contacts";
import { daypartFor, type ChecklistKind, type Daypart, type WeekDot } from "@/lib/home/home-day";
import { formatDate } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { hapticImpact } from "@/lib/native/haptics";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { PremiumImage } from "@/components/ui/PremiumImage";
import type { InboxCoachDTO } from "@/lib/services/messages.service";

function reducedMotion(): boolean {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The part of the day, known only after mount so server and client agree. */
export function useDaypart(): Daypart | null {
  const [part, setPart] = useState<Daypart | null>(null);
  useEffect(() => {
    const update = () => setPart(daypartFor(new Date().getHours()));
    update();
    const timer = window.setInterval(update, 5 * 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return part;
}

/** A drop of water from the button into the water ring. */
function flyDrop(from: Element) {
  const ring = document.querySelector(".hm-pulse .ink-ring");
  if (!ring || reducedMotion()) return 0;
  const a = from.getBoundingClientRect();
  const b = ring.getBoundingClientRect();
  const drop = document.createElement("span");
  drop.className = "hm-drop";
  drop.setAttribute("aria-hidden", "true");
  drop.style.left = `${a.left + a.width / 2}px`;
  drop.style.top = `${a.top + a.height / 2}px`;
  document.body.appendChild(drop);
  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const run = drop.animate(
    [
      { transform: "translate(-50%, -50%) scale(0.6)", opacity: 0 },
      { transform: `translate(calc(-50% + ${dx * 0.45}px), calc(-50% + ${dy * 0.7}px)) scale(1.15)`, opacity: 1, offset: 0.55 },
      { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(0.3)`, opacity: 0 },
    ],
    { duration: 620, easing: "cubic-bezier(0.3, 0, 0.2, 1)" },
  );
  run.onfinish = () => drop.remove();
  ring.classList.remove("hm-ring--sip");
  void (ring as HTMLElement).offsetWidth;
  ring.classList.add("hm-ring--sip");
  return 560;
}

/**
 * One tap to the coach who logs it: water and a finished workout open the
 * chat with a ready draft (you still press send), the meal opens Maya's camera.
 */
export function QuickLog() {
  const { t } = useLang();
  const router = useRouter();

  const go = (event: MouseEvent<HTMLElement>, href: string, draft?: { coach: ContactId; text: string }, drop = false) => {
    event.preventDefault();
    void hapticImpact("light");
    if (draft) setChatDraft(draft.coach, draft.text);
    const wait = drop ? flyDrop(event.currentTarget) : 0;
    window.setTimeout(() => router.push(href), wait);
  };

  const items = [
    {
      key: "water",
      icon: Droplet,
      label: t("home.quick.water"),
      href: "/chat/maya",
      coach: "maya" as const,
      onClick: (e: MouseEvent<HTMLElement>) =>
        go(e, "/chat/maya", { coach: "maya", text: t("home.quick.water_draft") }, true),
    },
    {
      key: "meal",
      icon: Camera,
      label: t("home.quick.meal"),
      href: "/chat/maya?camera=1",
      coach: "maya" as const,
      onClick: (e: MouseEvent<HTMLElement>) => go(e, "/chat/maya?camera=1"),
    },
    {
      key: "workout",
      icon: Dumbbell,
      label: t("home.quick.workout"),
      href: "/chat/alex",
      coach: "alex" as const,
      onClick: (e: MouseEvent<HTMLElement>) =>
        go(e, "/chat/alex", { coach: "alex", text: t("home.quick.workout_draft") }),
    },
  ];

  return (
    <section className="hm-quick ink-enter" style={{ "--i": 1 } as CSSProperties} aria-label={t("home.quick.label")}>
      {items.map((item, i) => {
        const Icon = item.icon;
        return (
          <Link
            key={item.key}
            href={item.href}
            className="hm-quick__item ink-press"
            data-kind={item.key}
            data-coach={item.coach}
            style={{ "--q": i } as CSSProperties}
            onClick={item.onClick}
          >
            <span className="hm-quick__icon" aria-hidden>
              <Icon className="h-4 w-4" strokeWidth={2.2} />
            </span>
            <span className="hm-quick__label">{item.label}</span>
          </Link>
        );
      })}
    </section>
  );
}

const CHECK_TITLES: Record<ChecklistKind, string> = {
  check_in: "home.today_job.check_in.title",
  meal: "home.today_job.meal.title",
  workout: "home.today_job.workout.title",
  water: "home.today_job.water.title",
};

/** Today's four basics under the job card; done ones are struck through. */
export function TodayChecklist({
  items,
  current,
}: {
  items: { kind: ChecklistKind; done: boolean }[];
  current: ChecklistKind | null;
}) {
  const { t } = useLang();
  return (
    <ul className="hm-checks">
      {items.map((item, i) => (
        <li
          key={item.kind}
          className="hm-check"
          data-done={item.done || undefined}
          data-current={(!item.done && item.kind === current) || undefined}
          style={{ "--i": i } as CSSProperties}
        >
          <span className="hm-check__box" aria-hidden>
            {item.done ? <Check className="h-3 w-3" strokeWidth={3.2} /> : null}
          </span>
          <span className="hm-check__text">{t(CHECK_TITLES[item.kind])}</span>
          <span className="sr-only">{item.done ? t("streak.checkin_done") : ""}</span>
        </li>
      ))}
    </ul>
  );
}

/** Seven dots for the last seven days; lit while the streak covered them. */
export function WeekStrip({ dots }: { dots: WeekDot[] }) {
  const { t, lang } = useLang();
  return (
    <div className="hm-week" aria-label={t("home.weekly_review.label")}>
      {dots.map((dot, i) => {
        const [y, m, d] = dot.iso.split("-").map(Number);
        const day = new Date(y, m - 1, d);
        return (
          <span
            key={dot.iso}
            className="hm-week__day"
            data-lit={dot.lit || undefined}
            data-today={dot.today || undefined}
            style={{ "--i": i } as CSSProperties}
            title={formatDate(day, lang, { weekday: "long", day: "numeric", month: "long" })}
          >
            <span className="hm-week__dot" aria-hidden />
            <span className="hm-week__label" aria-hidden>
              {formatDate(day, lang, { weekday: "narrow" })}
            </span>
          </span>
        );
      })}
    </div>
  );
}

/** Kai says the day's tip in a speech bubble. */
export function KaiSays({ avatar, label, text }: { avatar: string; label: string; text: string }) {
  return (
    <div className="hm-kai">
      <span className="contact-avatar hm-kai__face" aria-hidden>
        <PremiumImage src={publicAssetUrl(avatar)} alt="" width={48} height={48} sizes="48px" className="hm-kai__img" />
      </span>
      <div className="hm-kai__bubble">
        <p className="ink-kicker">{label}</p>
        <p className="hm-note__text">{text}</p>
      </div>
    </div>
  );
}

export type CoachInboxLine = { preview: string; unread: number };

/** The newest line from each coach, as the inbox shows it. */
export function useCoachInbox(enabled: boolean): Partial<Record<string, CoachInboxLine>> {
  const { t } = useLang();
  const [lines, setLines] = useState<Partial<Record<string, CoachInboxLine>>>({});
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void apiGet<{ inbox: InboxCoachDTO[] }>("/api/messages")
      .then((res) => {
        if (cancelled) return;
        const next: Partial<Record<string, CoachInboxLine>> = {};
        for (const row of res.inbox) {
          const raw = row.preview.startsWith("contact.") ? t(row.preview) : row.preview;
          next[row.coachId] = {
            preview: splitReplyQuote(raw).body.replace(/\s+/g, " ").trim(),
            unread: row.unreadCount,
          };
        }
        setLines(next);
      })
      .catch(() => {
        // The cards keep showing each coach's role.
      });
    return () => {
      cancelled = true;
    };
  }, [enabled, t]);
  return lines;
}

