"use client";

import Link from "next/link";
import { Check, X } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/legal/constants";
import { SiteFooter } from "../SiteFooter";
import { SiteNav } from "../SiteNav";
import { FinalCall } from "../home/Questions";
import { useLang } from "./texts";

/** How long each thing stays, as a share of the longest fixed time (36 months). */
const STAYS = [
  ["photos", 0],
  ["chat", 24 / 36],
  ["metrics", 1],
  ["account", null],
] as const;

const DOCUMENTS = [
  ["/privacy", "legal.privacy_policy"],
  ["/kvkk", "legal.kvkk"],
  ["/terms", "legal.terms"],
  ["/cookies", "legal.cookie_policy"],
  ["/disclaimer", "legal.medical_disclaimer"],
  ["/delete-account", "legal.delete_account"],
] as const;

export function TrustPage() {
  const { t } = useLang();
  return (
    <div className="site">
      <SiteNav page="trust" />
      <main id="main-content" tabIndex={-1}>
        <section className="s-top">
          <div className="s-wrap">
            <h1 className="s-h1">{t("trust.title")}</h1>
            <p className="s-lead">{t("trust.body")}</p>
          </div>
        </section>

        <section className="s-wrap" aria-labelledby="keep">
          <h2 id="keep" className="s-h2 s-keep__title">
            {t("trust.keep.title")}
          </h2>
          <div className="s-keep">
            <div>
              <h3 className="s-h3">{t("trust.keep.yes")}</h3>
              <ul>
                {[1, 2, 3, 4].map((n) => (
                  <li key={n}>
                    <Check size={20} aria-hidden />
                    {t(`trust.keep.yes.${n}`)}
                  </li>
                ))}
              </ul>
            </div>
            <div data-empty>
              <h3 className="s-h3">{t("trust.keep.no")}</h3>
              <ul>
                {[1, 2, 3, 4].map((n) => (
                  <li key={n}>
                    <X size={20} aria-hidden />
                    {t(`trust.keep.no.${n}`)}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section className="s-section s-wrap s-two">
          <div>
            <h2 className="s-h2">{t("trust.who.title")}</h2>
            <p className="s-lead">{t("trust.who.body")}</p>
            <Link href="/privacy" className="s-link">
              {t("legal.privacy_policy")}
            </Link>
          </div>
          <dl className="s-rows">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n}>
                <dt>{t(`trust.who.${n}.name`)}</dt>
                <dd>{t(`trust.who.${n}.what`)}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="s-stay">
          <div className="s-wrap s-section">
            <h2 className="s-h2">{t("trust.long.title")}</h2>
            <dl>
              {STAYS.map(([id, share]) => (
                <div key={id}>
                  <dt>{t(`trust.long.${id}`)}</dt>
                  <dd>
                    {t(`trust.long.${id}_value`)}
                    <i
                      aria-hidden
                      data-open={share === null || undefined}
                      style={{ inlineSize: `${(share ?? 1) * 100}%` }}
                    />
                  </dd>
                </div>
              ))}
            </dl>
            <p className="s-small">{t("trust.long.note")}</p>
          </div>
        </section>

        <section className="s-section s-wrap s-lists">
          <div>
            <h2 className="s-h2">{t("trust.you.title")}</h2>
            <ul>
              {[1, 2, 3, 4, 5].map((n) => (
                <li key={n}>
                  <Check size={20} aria-hidden />
                  {t(`trust.you.${n}`)}
                </li>
              ))}
            </ul>
            <p>{t("trust.you.where")}</p>
          </div>
          <div>
            <h2 className="s-h2">{t("trust.ai.title")}</h2>
            <ul>
              {[1, 2, 3, 4].map((n) => (
                <li key={n}>
                  <X size={20} aria-hidden />
                  {t(`trust.ai.${n}`)}
                </li>
              ))}
            </ul>
            <p>{t("trust.ai.emergency")}</p>
          </div>
        </section>

        <section className="s-wrap s-two s-two--last">
          <div id="security">
            <h2 className="s-h3">{t("trust.report.title")}</h2>
            <p>{t("trust.report.body", { email: SUPPORT_EMAIL })}</p>
          </div>
          <div>
            <h2 className="s-h3">{t("trust.docs.title")}</h2>
            <p className="s-docs">
              {DOCUMENTS.map(([href, key]) => (
                <Link key={href} href={href} className="s-link">
                  {t(key)}
                </Link>
              ))}
            </p>
          </div>
        </section>
        <FinalCall />
      </main>
      <SiteFooter />
    </div>
  );
}
