"use client";

import { COACHES } from "../coaches";
import { Phone } from "../Phone";
import { useLang } from "../texts";

/** The real sizes of the pictures, so the page keeps their place while they load. */
const FIGURES = {
  alex: [468, 489],
  maya: [449, 495],
  leo: [467, 445],
  kai: [480, 475],
} as const;

export function Coaches() {
  const { t } = useLang();
  return (
    <section id="coaches" className="s-section s-coaches">
      <div className="s-wrap">
        <header className="s-head">
          <h2 className="s-h2">{t("site.coaches.title")}</h2>
          <p className="s-lead">{t("site.coaches.body")}</p>
        </header>

        {COACHES.map(({ id, name }) => (
          <article key={id} id={id} data-coach={id} className="s-coach">
            <div className="s-coach__text">
              <h3>{t(`site.${id}.title`)}</h3>
              <p>{t(`site.${id}.body`)}</p>
            </div>
            <dl className="s-coach__pairs">
              {[1, 2, 3, 4].map((n) => (
                <div key={n}>
                  <dt>{t(`site.${id}.${n}.you`)}</dt>
                  <dd>{t(`site.${id}.${n}.does`)}</dd>
                </div>
              ))}
            </dl>
            <div className="s-coach__show">
              <img
                src={`/site/team/${id}-show.webp`}
                width={FIGURES[id][0]}
                height={FIGURES[id][1]}
                alt=""
                loading="lazy"
                decoding="async"
              />
              <Phone shot={id} alt={t("site.coaches.shot", { name })} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}
