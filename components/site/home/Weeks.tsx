"use client";

import type { CoachId } from "../coaches";
import { useLang } from "../texts";

/** Who does the work in each of the six moments; the first one is yours. */
const STEPS: (CoachId | undefined)[] = [undefined, "alex", "maya", "alex", "kai", "leo"];
/** The same moments on the strip of days. */
const DAYS: Record<number, CoachId> = { 1: "alex", 2: "maya", 5: "alex", 7: "kai", 14: "leo" };

export function Weeks() {
  const { t } = useLang();
  return (
    <section id="how" className="s-section s-weeks">
      <div className="s-wrap s-weeks__grid">
        <div className="s-weeks__side">
          <h2 className="s-h2">{t("site.weeks.title")}</h2>
          <div className="s-weeks__days" aria-hidden>
            {Array.from({ length: 14 }, (_, index) => (
              <i key={index} data-coach={DAYS[index + 1]}>
                {index + 1}
              </i>
            ))}
          </div>
        </div>
        <ol>
          {STEPS.map((coach, index) => (
            <li key={index} data-coach={coach}>
              <h3 className="s-h3">{t(`site.weeks.${index + 1}.when`)}</h3>
              <p>{t(`site.weeks.${index + 1}.what`)}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
