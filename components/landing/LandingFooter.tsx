"use client";

import Image from "next/image";
import Link from "next/link";
import { useLang } from "@/lib/lang-context";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";

export function LandingFooter() {
  const { t } = useLang();

  return (
    <footer className="landing-footer">
      <div className="landing-container">
        <div className="landing-footer-top">
          <div className="landing-footer-intro">
            <Link href="/" className="landing-brand" aria-label="Kaify Ai">
              <Image src="/kaify-logo.png" alt="" width={48} height={48} />
              <span className="landing-brand-word" aria-hidden>
                Kaify Ai
              </span>
            </Link>
            <p>{t("landing.hero.eyebrow")}</p>
          </div>

          <nav aria-label={t("landing.footer.nav_label")} className="landing-footer-nav">
            <Link href="/#about">{t("landing.nav.about")}</Link>
            <Link href="/#coaches">{t("landing.nav.coaches")}</Link>
            <Link href="/#features">{t("landing.nav.features")}</Link>
            <Link href="/#faq">{t("landing.nav.faq")}</Link>
            <Link href="/pricing">{t("landing.nav.pricing")}</Link>
            <Link href="/privacy">{t("legal.privacy")}</Link>
            <Link href="/refund">{t("legal.refund")}</Link>
            <Link href="/terms">{t("legal.terms")}</Link>
            <Link href="/cookies">{t("legal.cookies")}</Link>
            <CookiePreferencesButton />
            <Link href="/disclaimer">{t("legal.disclaimer")}</Link>
            <Link href="/kvkk">{t("legal.kvkk")}</Link>
            <Link href="/delete-account">{t("legal.delete_account")}</Link>
          </nav>
        </div>
      </div>

      <span className="landing-footer-word" aria-hidden data-footer-word>
        {"Kaify".split("").map((letter, i) => (
          <span key={i} className="landing-footer-letter">
            {letter}
          </span>
        ))}
      </span>

      <div className="landing-container landing-footer-bottom">
        <span>Kaify Ai © 2026</span>
      </div>
    </footer>
  );
}
