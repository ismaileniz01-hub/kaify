"use client";

import Link from "next/link";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";
import { LEGAL_OPERATIONAL_ADDRESS, SUPPORT_EMAIL } from "@/lib/legal/constants";
import { StoreLinks } from "./StoreLinks";
import { useLang } from "./texts";

const PRODUCT = [
  ["/#coaches", "site.nav.coaches"],
  ["/#how", "site.nav.how"],
  ["/pricing", "landing.nav.pricing"],
] as const;

const HELP = [
  ["/help", "site.footer.help_center"],
  ["/trust", "site.nav.trust"],
] as const;

export function SiteFooter() {
  const { t } = useLang();
  return (
    <footer className="s-foot">
      <div className="s-wrap">
        <div className="s-foot__top">
          <div className="s-foot__intro">
            <Link href="/" className="s-nav__brand" aria-label="Kaify AI">
              <KaifyMark size={16} />
            </Link>
            <span className="s-line" aria-hidden>
              <i data-coach="alex" />
              <i data-coach="maya" />
              <i data-coach="leo" />
              <i data-coach="kai" />
            </span>
            <p className="s-small">{t("site.footer.line")}</p>
          </div>

          <nav className="s-foot__cols" aria-label={t("landing.footer.nav_label")}>
            <div>
              <h2>{t("site.footer.product")}</h2>
              <ul>
                {PRODUCT.map(([href, key]) => (
                  <li key={href}>
                    <Link href={href}>{t(key)}</Link>
                  </li>
                ))}
                <StoreLinks />
              </ul>
            </div>
            <div>
              <h2>{t("site.footer.help")}</h2>
              <ul>
                {HELP.map(([href, key]) => (
                  <li key={href}>
                    <Link href={href}>{t(key)}</Link>
                  </li>
                ))}
                <li>
                  <a href={`mailto:${SUPPORT_EMAIL}`}>{SUPPORT_EMAIL}</a>
                </li>
              </ul>
            </div>
            <div>
              <h2>{t("site.footer.company")}</h2>
              <ul>
                <li>
                  <Link href="/about">{t("site.nav.about")}</Link>
                </li>
              </ul>
              <address className="s-small">{LEGAL_OPERATIONAL_ADDRESS}</address>
            </div>
            <div>
              <h2>{t("site.footer.legal")}</h2>
              <ul>
                <li>
                  <Link href="/terms">{t("legal.terms")}</Link>
                </li>
                <li>
                  <Link href="/privacy">{t("legal.privacy")}</Link>
                </li>
                <li>
                  <Link href="/refund">{t("legal.refund")}</Link>
                </li>
                <li>
                  <Link href="/cookies">{t("legal.cookies")}</Link>
                </li>
                <li>
                  <CookiePreferencesButton />
                </li>
                <li>
                  <Link href="/disclaimer">{t("legal.disclaimer")}</Link>
                </li>
                <li>
                  <Link href="/kvkk">{t("legal.kvkk")}</Link>
                </li>
                <li>
                  <Link href="/delete-account">{t("legal.delete_account")}</Link>
                </li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="s-foot__end">
          <p>{t("site.footer.medical")}</p>
          <span>{t("site.footer.rights", { year: 2026 })}</span>
        </div>
      </div>
    </footer>
  );
}
