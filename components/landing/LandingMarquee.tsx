"use client";

import { useLang } from "@/lib/lang-context";
import { COACH_ROSTER } from "./coach-roster";

type CoachKey = "landing.coaches.alex.role";

/**
 * A band of the team's names and roles between the hero and the story. It
 * drifts on its own (CSS); with motion on, the motion layer takes it over so
 * scrolling speeds it up, flips its direction and leans it into the motion.
 * Decorative: the same names and roles are read in full in the sections.
 */
export function LandingMarquee() {
  const { t } = useLang();
  const items = COACH_ROSTER.map((coach) => ({
    id: coach.id,
    name: coach.name,
    role: t(`landing.coaches.${coach.id}.role` as CoachKey),
    color: coach.color,
  }));
  // Two identical halves make the loop seamless (the track moves by -50%).
  const run = [...items, ...items, ...items, ...items];

  return (
    <div className="home-marquee" aria-hidden data-marquee>
      <div className="home-marquee-track" data-marquee-track>
        {run.map((item, i) => (
          <span key={`${item.id}-${i}`} className="home-marquee-item" style={{ "--c": item.color } as React.CSSProperties}>
            <span className="home-marquee-name">{item.name}</span>
            <span className="home-marquee-role">{item.role}</span>
            <span className="home-marquee-star">✦</span>
          </span>
        ))}
      </div>
    </div>
  );
}
