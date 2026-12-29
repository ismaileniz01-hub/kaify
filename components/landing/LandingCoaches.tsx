"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useLang } from "@/lib/lang-context";
import { COACH_ROSTER } from "./coach-roster";
import { announceCoach, onCoachRequest } from "./coach-events";

type CoachKey = "landing.coaches.alex.role";
const key = (id: string, field: string) => `landing.coaches.${id}.${field}` as CoachKey;

const WIDE = "(min-width: 1024px)";
const MOTION_OK = "(prefers-reduced-motion: no-preference)";
/** How long a story stays up before the next coach slides in (phones). */
const STORY_MS = 6500;
/** After the visitor swipes or taps, autoplay waits this long. */
const RESUME_MS = 12000;

function matches(query: string) {
  return typeof window !== "undefined" && window.matchMedia(query).matches;
}

/**
 * Wide screens: the panel nearest the middle of the viewport is the active
 * coach (vertical scroll). Phones: the panels are a horizontal story track and
 * the snapped card is the active coach; it advances on its own while the
 * section is on screen, like stories.
 */
function useCoachStories(count: number) {
  const sectionRef = useRef<HTMLElement>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const [active, setActive] = useState(0);
  const [inView, setInView] = useState(false);
  const [paused, setPaused] = useState(false);
  const resumeTimer = useRef<number | undefined>(undefined);

  // Wide: vertical scroll picks the coach.
  useEffect(() => {
    const list = listRef.current;
    if (!list || typeof IntersectionObserver === "undefined" || !matches(WIDE)) return;
    const panels = Array.from(list.querySelectorAll<HTMLElement>("[data-coach-panel]"));
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const index = Number((entry.target as HTMLElement).dataset.coachPanel);
          if (Number.isInteger(index) && index >= 0 && index < count) setActive(index);
        }
      },
      { rootMargin: "-48% 0px -48% 0px" },
    );
    panels.forEach((panel) => observer.observe(panel));
    return () => observer.disconnect();
  }, [count]);

  // Phones: the snapped card picks the coach.
  useEffect(() => {
    const list = listRef.current;
    if (!list || matches(WIDE)) return;
    let frame = 0;
    const onScroll = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const width = list.clientWidth || 1;
        const index = Math.round(Math.abs(list.scrollLeft) / width);
        setActive(Math.max(0, Math.min(count - 1, index)));
      });
    };
    list.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      list.removeEventListener("scroll", onScroll);
    };
  }, [count]);

  // Autoplay only runs while the section is actually on screen.
  useEffect(() => {
    const section = sectionRef.current;
    if (!section || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.45 });
    observer.observe(section);
    return () => observer.disconnect();
  }, []);

  const goTo = useCallback(
    (index: number, smooth = true) => {
      const list = listRef.current;
      const next = ((index % count) + count) % count;
      if (!list || matches(WIDE)) {
        setActive(next);
        return;
      }
      const rtl = getComputedStyle(list).direction === "rtl";
      list.scrollTo({
        left: (rtl ? -1 : 1) * next * list.clientWidth,
        behavior: smooth && matches(MOTION_OK) ? "smooth" : "auto",
      });
    },
    [count],
  );

  const holdAutoplay = useCallback(() => {
    setPaused(true);
    window.clearTimeout(resumeTimer.current);
    resumeTimer.current = window.setTimeout(() => setPaused(false), RESUME_MS);
  }, []);

  useEffect(() => () => window.clearTimeout(resumeTimer.current), []);

  const autoplay = inView && !paused && !matches(WIDE) && matches(MOTION_OK);
  useEffect(() => {
    if (!autoplay) return;
    const timer = window.setTimeout(() => goTo(active + 1), STORY_MS);
    return () => window.clearTimeout(timer);
  }, [autoplay, active, goTo]);

  // A tap on a hero chip opens that coach's story.
  useEffect(
    () =>
      onCoachRequest((index) => {
        holdAutoplay();
        // Wait for the anchor jump to land before sliding.
        window.setTimeout(() => goTo(index, false), 60);
      }),
    [goTo, holdAutoplay],
  );

  return { sectionRef, listRef, active, autoplay, goTo, holdAutoplay };
}

export function LandingCoaches() {
  const { t } = useLang();
  const { sectionRef, listRef, active, autoplay, goTo, holdAutoplay } = useCoachStories(COACH_ROSTER.length);
  const activeCoach = COACH_ROSTER[active];

  useEffect(() => {
    announceCoach(active, activeCoach.color);
  }, [active, activeCoach.color]);

  const step = (delta: number) => {
    holdAutoplay();
    goTo(active + delta);
  };

  return (
    <section
      ref={sectionRef}
      id="coaches"
      className="home-section home-coaches"
      aria-labelledby="home-coaches-title"
      style={{ "--coach": activeCoach.color } as React.CSSProperties}
    >
      <div className="home-coaches-ambient" aria-hidden />
      <div className="landing-container">
        <header className="home-head" data-reveal>
          <p className="landing-label">{t("landing.coaches.eyebrow")}</p>
          <h2 id="home-coaches-title" className="landing-display home-h2">
            {t("landing.coaches.headline")}{" "}
            <span className="home-h2-soft">{t("landing.coaches.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.coaches.intro")}</p>
        </header>

        <div className="home-coach-layout">
          <div className="home-coach-stage" aria-hidden>
            <div className="home-coach-stage-inner">
              {COACH_ROSTER.map((coach, i) => (
                <figure
                  key={coach.id}
                  className="home-coach-figure"
                  data-active={i === active}
                  style={{ "--c": coach.color } as React.CSSProperties}
                >
                  <span className="home-coach-word">{coach.name}</span>
                  <span className="home-coach-halo" />
                  <Image
                    src={publicAssetUrl(coach.figure)}
                    alt=""
                    width={512}
                    height={512}
                    sizes="40vw"
                    className="home-coach-img"
                  />
                </figure>
              ))}
              <ol className="home-coach-progress">
                {COACH_ROSTER.map((coach, i) => (
                  <li key={coach.id} data-active={i === active} style={{ "--c": coach.color } as React.CSSProperties} />
                ))}
              </ol>
            </div>
          </div>

          <div className="home-coach-stories">
            {/* Story bars (phones): done, running, waiting. */}
            <div className="home-story-bars" aria-hidden data-autoplay={autoplay}>
              {COACH_ROSTER.map((coach, i) => (
                <span
                  key={i === active ? `${coach.id}-on` : coach.id}
                  className="home-story-bar"
                  data-state={i < active ? "done" : i === active ? "on" : "off"}
                  style={{ "--c": coach.color, "--story-ms": `${STORY_MS}ms` } as React.CSSProperties}
                />
              ))}
            </div>

            <ol
              className="home-coach-panels"
              ref={listRef}
              onPointerDown={holdAutoplay}
              onTouchStart={holdAutoplay}
            >
              {COACH_ROSTER.map((coach, i) => (
                <li
                  key={coach.id}
                  className="home-coach-panel"
                  data-coach-panel={i}
                  data-active={i === active}
                  style={{ "--c": coach.color } as React.CSSProperties}
                >
                  <figure className="home-coach-mobile-figure" aria-hidden data-gyro="1">
                    <span className="home-coach-halo" />
                    <span className="home-coach-word home-coach-word--mobile">{coach.name}</span>
                    <Image
                      src={publicAssetUrl(coach.figure)}
                      alt=""
                      width={512}
                      height={512}
                      sizes="60vw"
                      className="home-coach-img"
                    />
                  </figure>

                  <div className="home-coach-body">
                    <div className="home-coach-chip">
                      <span className="home-face" style={{ "--coach": coach.color } as React.CSSProperties}>
                        <Image
                          src={publicAssetUrl(coach.face)}
                          alt=""
                          width={96}
                          height={96}
                          data-cropped={coach.faceIsCropped}
                          style={{ objectPosition: coach.facePosition }}
                        />
                      </span>
                      <span>
                        <span className="home-coach-name">{coach.name}</span>
                        <span className="home-coach-role">{t(key(coach.id, "role"))}</span>
                      </span>
                    </div>

                    <h3 className="landing-display home-coach-heading">{t(key(coach.id, "heading"))}</h3>
                    <p className="home-coach-desc">{t(key(coach.id, "desc"))}</p>

                    <div className="home-chat" role="group" aria-label={coach.name}>
                      <span className="home-typing" aria-hidden>
                        <span />
                        <span />
                        <span />
                      </span>
                      <p className="home-bubble home-bubble--coach">{t(key(coach.id, "quote"))}</p>
                      <p className="home-bubble home-bubble--you">{t(key(coach.id, "reply"))}</p>
                    </div>
                  </div>
                </li>
              ))}
            </ol>

            <div className="home-story-nav">
              <button type="button" className="home-story-btn" aria-label={t("landing.coaches.prev")} onClick={() => step(-1)}>
                <ChevronLeft className="h-5 w-5 rtl:rotate-180" aria-hidden />
              </button>
              <p className="home-story-hint">{t("landing.coaches.swipe")}</p>
              <button type="button" className="home-story-btn" aria-label={t("landing.coaches.next")} onClick={() => step(1)}>
                <ChevronRight className="h-5 w-5 rtl:rotate-180" aria-hidden />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
