"use client";

import type { CSSProperties } from "react";
import { Phone } from "../Phone";
import { useLang } from "../texts";

/** Kai changes on these days of a streak (lib/kai-level.ts). */
const KAI = [
  { day: 1, width: 354, height: 420 },
  { day: 31, width: 352, height: 420 },
  { day: 61, width: 424, height: 420 },
  { day: 120, width: 433, height: 420 },
];

export function Progress() {
  const { t } = useLang();
  return (
    <section id="progress" className="s-section s-progress">
      <div className="s-wrap s-progress__grid">
        <div className="s-progress__numbers">
          <div>
            <h2 className="s-h2">{t("site.progress.title")}</h2>
            <p className="s-lead">{t("site.progress.body")}</p>
          </div>
          <div className="s-progress__phones">
            <Phone shot="week" alt={t("site.progress.shot")} />
            <Phone shot="home" alt={t("site.progress.shot_home")} />
          </div>
        </div>
        <div className="s-progress__kai" data-coach="kai">
          <div>
            <h2 className="s-h3">{t("site.grow.title")}</h2>
            <p>{t("site.grow.body")}</p>
          </div>
          <ol>
            {KAI.map(({ day, width, height }, index) => (
              <li key={day} style={{ "--stage": index } as CSSProperties}>
                <img
                  src={`/site/team/kai-${index + 1}.webp`}
                  width={width}
                  height={height}
                  alt=""
                  loading="lazy"
                  decoding="async"
                />
                <span>{t("site.grow.day", { n: day })}</span>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
