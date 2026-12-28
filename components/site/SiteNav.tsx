"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { hasBrowserAuthCookie } from "@/lib/auth/browser-auth-hint";
import { hasPaidPlan } from "@/lib/auth/post-auth-redirect";
import { useSessionOptional } from "@/lib/session-contexts";
import { AccountMenu, useAccountSnapshot } from "./AccountMenu";
import { LangSelect } from "./LangSelect";
import { useLang } from "./texts";

export type SitePage = "home" | "pricing" | "trust" | "help" | "about" | "account";

const LINKS: { href: string; key: string; page?: SitePage }[] = [
  { href: "/#coaches", key: "site.nav.coaches" },
  { href: "/#how", key: "site.nav.how" },
  { href: "/pricing", key: "landing.nav.pricing", page: "pricing" },
  { href: "/trust", key: "site.nav.trust", page: "trust" },
  { href: "/help", key: "site.nav.help", page: "help" },
];

const ACCOUNT_LINKS: typeof LINKS = [
  { href: "/welcome", key: "nav.home" },
  { href: "/settings", key: "nav.settings" },
  { href: "/pricing", key: "landing.nav.pricing" },
  { href: "/help", key: "site.nav.help" },
];

export function SiteNav({ page }: { page?: SitePage }) {
  const { t } = useLang();
  const session = useSessionOptional();
  const isAuthenticated = session?.isAuthenticated ?? hasBrowserAuthCookie();
  const isLoading = session?.isLoading ?? false;
  const snapshot = useAccountSnapshot(isAuthenticated);
  const [solid, setSolid] = useState(false);
  const [late, setLate] = useState(false);
  const [open, setOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onScroll = () => {
      setSolid(window.scrollY > 24);
      setLate(window.scrollY > 520);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // K-078: the menu takes focus when it opens; Escape closes it and gives the
  // focus back to the button. The page behind it does not scroll.
  useEffect(() => {
    if (!open) return;
    document.body.style.overflow = "hidden";
    menuRef.current?.querySelector<HTMLElement>("a[href], button, select")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = "";
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  const links = page === "account" ? ACCOUNT_LINKS : LINKS;
  const ctaHref = isLoading ? "#" : isAuthenticated ? (hasPaidPlan(snapshot) ? "/welcome" : "/pricing") : "/signup";
  const ctaLabel = isLoading ? "…" : isAuthenticated ? t("landing.nav.go_to_app") : t("landing.nav.signup");
  const current = (link: (typeof LINKS)[number]) => (link.page && link.page === page ? ("page" as const) : undefined);

  return (
    <>
      <header className="s-nav" data-solid={solid || open} data-late={late}>
        <div className="s-wrap s-nav__bar">
          <Link href="/" className="s-nav__brand" aria-label="Kaify AI">
            <KaifyMark size={16} />
          </Link>

          <nav aria-label={t("landing.nav.label")} className="s-nav__links">
            {links.map((link) => (
              <Link key={link.href} href={link.href} aria-current={current(link)}>
                {t(link.key)}
              </Link>
            ))}
          </nav>

          <div className="s-nav__side">
            <LangSelect />
            {isLoading ? null : isAuthenticated ? (
              <AccountMenu snapshot={snapshot} />
            ) : (
              <Link href="/login?mode=signin" className="s-nav__signin">
                {t("landing.nav.login")}
              </Link>
            )}
            <Link href={ctaHref} aria-disabled={isLoading} className="s-btn s-btn--small">
              {ctaLabel}
            </Link>
            <button
              ref={toggleRef}
              type="button"
              className="s-nav__toggle"
              aria-expanded={open}
              aria-controls="site-menu"
              aria-label={open ? t("landing.nav.close") : t("landing.nav.menu")}
              onClick={() => setOpen((now) => !now)}
            >
              {open ? <X size={20} aria-hidden /> : <Menu size={20} aria-hidden />}
            </button>
          </div>
        </div>

        {open ? (
          <div id="site-menu" ref={menuRef} className="s-menu">
            <nav aria-label={t("landing.nav.label")}>
              {links.map((link) => (
                <Link key={link.href} href={link.href} aria-current={current(link)} onClick={() => setOpen(false)}>
                  {t(link.key)}
                </Link>
              ))}
              {isAuthenticated ? null : (
                <Link href="/login?mode=signin" onClick={() => setOpen(false)}>
                  {t("landing.nav.login")}
                </Link>
              )}
            </nav>
            <div className="s-menu__foot">
              <Link href={ctaHref} className="s-btn" onClick={() => setOpen(false)}>
                {ctaLabel}
              </Link>
              <LangSelect />
            </div>
          </div>
        ) : null}
      </header>
    </>
  );
}
