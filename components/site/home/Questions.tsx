"use client";

import Link from "next/link";
import { QuestionList } from "../QuestionList";
import { COACHES } from "../coaches";
import { useLang } from "../texts";

export function Questions() {
  const { t } = useLang();
  return (
    <section id="questions" className="s-section s-questions">
      <div className="s-wrap s-questions__grid">
        <div>
          <h2 className="s-h2">{t("site.faq.title")}</h2>
          <Link href="/help" className="s-link">
            {t("site.faq.more")}
          </Link>
        </div>
        <QuestionList
          items={[1, 2, 3, 4, 5, 6, 7, 8].map((n) => ({
            id: `question-${n}`,
            q: t(`site.faq.${n}.q`),
            a: t(`site.faq.${n}.a`),
          }))}
        />
      </div>
    </section>
  );
}

export function FinalCall() {
  const { t } = useLang();
  return (
    <section className="s-final">
      <div className="s-wrap s-final__grid">
        <div>
          <h2 className="s-h2">{t("site.final.title")}</h2>
          <p className="s-lead">{t("site.final.body")}</p>
          <Link href="/signup" className="s-btn">
            {t("site.hero.cta")}
          </Link>
        </div>
        <div className="s-final__team" aria-hidden>
          {COACHES.map(({ id }) => (
            <img
              key={id}
              data-coach={id}
              src={`/site/team/${id}.webp`}
              width={420}
              height={540}
              alt=""
              loading="lazy"
              decoding="async"
            />
          ))}
        </div>
      </div>
    </section>
  );
}
