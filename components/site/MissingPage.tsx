"use client";

import Link from "next/link";
import { SiteFooter } from "./SiteFooter";
import { SiteNav } from "./SiteNav";
import { useLang } from "./texts";

/** What a visitor sees at an address that does not exist. */
export function MissingPage() {
  const { t } = useLang();
  return (
    <div className="site">
      <SiteNav />
      <main id="main-content" tabIndex={-1} className="s-missing">
        <div className="s-wrap">
          <img src="/site/team/kai-show.webp" width={480} height={475} alt="" decoding="async" />
          <div className="s-missing__text">
            <h1 className="s-h1">{t("error.not_found.title")}</h1>
            <p className="s-lead">{t("error.not_found.subtitle")}</p>
            <div className="s-missing__go">
              <Link href="/" className="s-btn">
                {t("error.not_found.home")}
              </Link>
              <Link href="/help" className="s-btn s-btn--quiet">
                {t("site.footer.help_center")}
              </Link>
            </div>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
