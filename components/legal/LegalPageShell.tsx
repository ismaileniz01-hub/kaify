"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { LangSelect } from "@/components/site/LangSelect";
import { SiteFooter } from "@/components/site/SiteFooter";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";

type LegalPageShellProps = {
  title: string;
  titleKey?: string;
  subtitle?: string;
  /**
   * K-082: language of the page body when it does not follow the UI
   * language (the KVKK notice is Turkish only). Hard-coded subtitles are
   * English, so they are marked "en" unless this says otherwise.
   */
  contentLang?: string;
  children: ReactNode;
};

const DOCUMENTS = [
  ["/terms", "legal.terms"],
  ["/privacy", "legal.privacy_policy"],
  ["/refund", "legal.refund"],
  ["/cookies", "legal.cookie_policy"],
  ["/disclaimer", "legal.medical_disclaimer"],
  ["/kvkk", "legal.kvkk"],
  ["/delete-account", "legal.delete_account"],
] as const;

/**
 * Frame of the legal pages. The app opens them too, so the header has no
 * sales link, and the site footer appears only in a browser.
 */
export function LegalPageShell({
  title,
  titleKey,
  subtitle,
  contentLang,
  children,
}: LegalPageShellProps) {
  const { t } = useLang();
  const pathname = usePathname();
  const native = useNativeApp();
  const resolvedTitle = titleKey ? t(titleKey) : title;

  return (
    <div className="site">
      <header className="lg-bar">
        <div className="s-wrap">
          <Link href="/" className="s-nav__brand" aria-label="Kaify AI">
            <KaifyMark size={16} />
          </Link>
          <LangSelect />
        </div>
      </header>
      <div className="s-wrap lg">
        {/* K-084: wraps instead of overflowing 360px screens. */}
        <nav aria-label={t("legal.nav_label")} className="lg-nav">
          {DOCUMENTS.map(([href, key]) => (
            <Link key={href} href={href} aria-current={pathname === href ? "page" : undefined}>
              {t(key)}
            </Link>
          ))}
        </nav>
        <main id="main-content" tabIndex={-1} lang={contentLang} className="lg-main">
          <h1 className="s-h2">{resolvedTitle}</h1>
          {subtitle && (
            <p lang={contentLang ?? "en"} className="lg-date">
              {subtitle}
            </p>
          )}
          {children}
        </main>
      </div>
      {native === false ? <SiteFooter /> : null}
    </div>
  );
}
