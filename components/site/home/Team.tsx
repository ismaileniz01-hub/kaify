"use client";

import Link from "next/link";
import { COACHES } from "../coaches";
import { Phone } from "../Phone";
import { useLang } from "../texts";

/** The weekly meeting: the four of them around the phone it happens on. */
export function Team() {
  const { t } = useLang();
  return (
    <section id="team" className="s-section s-team">
      <div className="s-wrap">
        <div className="s-team__room">
          <div className="s-team__text">
            <h2 className="s-h2">{t("site.team.title")}</h2>
            <p className="s-lead">{t("site.team.body")}</p>
            <Link href="/pricing" className="s-link">
              {t("site.team.plans")}
            </Link>
          </div>
          <div className="s-team__four" aria-hidden>
            {COACHES.map(({ id }) => (
              <img
                key={id}
                src={`/site/team/${id}.webp`}
                width={420}
                height={540}
                alt=""
                loading="lazy"
                decoding="async"
              />
            ))}
          </div>
          <div className="s-team__screen">
            <Phone shot="team" alt={t("site.team.shot")} />
          </div>
        </div>
      </div>
    </section>
  );
}
