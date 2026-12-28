"use client";

import { LEGAL_OPERATIONAL_ADDRESS, SUPPORT_EMAIL } from "@/lib/legal/constants";
import { SiteFooter } from "../SiteFooter";
import { SiteNav } from "../SiteNav";
import { FinalCall } from "../home/Questions";
import { useLang } from "./texts";

export function AboutPage() {
  const { t } = useLang();
  return (
    <div className="site">
      <SiteNav page="about" />
      <main id="main-content" tabIndex={-1}>
        <section className="s-top">
          <div className="s-wrap">
            <h1 className="s-h1">{t("about.title")}</h1>
            <p className="s-lead">{t("about.body")}</p>
          </div>
        </section>

        <section className="s-wrap s-rules">
          <h2 className="s-h2">{t("about.rules.title")}</h2>
          <ul>
            {(["alex", "leo", "maya", "kai"] as const).map((coach, index) => (
              <li key={coach} data-coach={coach}>
                <h3 className="s-h3">{t(`about.rules.${index + 1}.title`)}</h3>
                <p>{t(`about.rules.${index + 1}.body`)}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="s-section s-wrap s-two">
          <div>
            <h2 className="s-h2">{t("about.where.title")}</h2>
            <p className="s-lead">{t("about.where.body")}</p>
          </div>
          <dl className="s-rows">
            <div>
              <dt>{t("about.where.mail")}</dt>
              <dd>
                <a href={`mailto:${SUPPORT_EMAIL}`} className="s-link">
                  {SUPPORT_EMAIL}
                </a>
              </dd>
            </div>
            <div>
              <dt>{t("about.where.reply")}</dt>
              <dd>{t("about.where.reply_value")}</dd>
            </div>
            <div>
              <dt>{t("about.where.address")}</dt>
              <dd>{LEGAL_OPERATIONAL_ADDRESS}</dd>
            </div>
          </dl>
        </section>
        <FinalCall />
      </main>
      <SiteFooter />
    </div>
  );
}
