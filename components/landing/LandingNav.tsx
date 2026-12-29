"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import { hasBrowserAuthCookie } from "@/lib/auth/browser-auth-hint";
import { hasPaidPlan } from "@/lib/auth/post-auth-redirect";
import { useLang } from "@/lib/lang-context";
import { whenPageIsUp } from "@/lib/page-is-up";
import { useSessionOptional } from "@/lib/session-contexts";
import { LandingAccountMenu, useAccountSnapshot } from "./LandingAccountMenu";
import { LandingLangSelect } from "./LandingLangSelect";
import { KaifyMark } from "@/components/brand/KaifyMark";

const LINKS = [
  { href: "#about", labelKey: "landing.nav.about" },
  { href: "#coaches", labelKey: "landing.nav.coaches" },
  { href: "#features", labelKey: "landing.nav.features" },
  { href: "#streak", labelKey: "landing.nav.streak" },
  { href: "#faq", labelKey: "landing.nav.faq" },
] as const;

/** Tracks which homepage section sits under the nav, for aria-current. */
function useActiveSection(enabled: boolean): string | null {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled || typeof IntersectionObserver === "undefined") return;
    const sections = LINKS.map((link) => document.getElementById(link.href.slice(1))).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (sections.length === 0) return;
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(`#${entry.target.id}`);
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, [enabled]);

  return active;
}

export function LandingNav({
  pricingPage = false,
  accountPage = false,
}: {
  pricingPage?: boolean;
  accountPage?: boolean;
}) {
  const { t } = useLang();
  const router = useRouter();
  const session = useSessionOptional();
  const cookieAuthed = hasBrowserAuthCookie();
  const isAuthenticated = session?.isAuthenticated ?? cookieAuthed;
  const isLoading = session?.isLoading ?? false;
  const snapshot = useAccountSnapshot(isAuthenticated);
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const toggleRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const activeSection = useActiveSection(!pricingPage && !accountPage);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Sign-up opens at once when it is tapped, but its code (130 KB) never
  // competes with the page being read: it is fetched when that one is done.
  useEffect(() => {
    if (isAuthenticated) return;
    const saving = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    if (saving) return;
    let timer: number | undefined;
    whenPageIsUp(() => {
      timer = window.setTimeout(() => router.prefetch("/signup"), 2500);
    });
    return () => window.clearTimeout(timer);
  }, [isAuthenticated, router]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  // K-078: the mobile menu takes focus when it opens and Escape closes it,
  // returning focus to the toggle.
  useEffect(() => {
    if (!menuOpen) return;
    menuRef.current?.querySelector<HTMLElement>("a[href], button, select")?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setMenuOpen(false);
      toggleRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);

  const homePrefix = pricingPage ? "/" : "";
  const appHref =
    isAuthenticated && hasPaidPlan(snapshot) ? "/welcome" : "/pricing";

  const primaryCtaHref = isLoading
    ? "#"
    : isAuthenticated
      ? appHref
      : "/signup";

  const primaryCtaLabel = isLoading
    ? "…"
    : isAuthenticated
      ? t("landing.nav.go_to_app")
      : t("landing.nav.signup");

  const navLinks = accountPage
    ? [
        { href: "/welcome", label: t("nav.home") },
        { href: "/settings", label: t("nav.settings") },
        { href: "/pricing", label: t("landing.nav.pricing") },
      ]
    : pricingPage
    ? [
        { href: "/#about", label: t("landing.nav.about") },
        { href: "/#coaches", label: t("landing.nav.coaches") },
        { href: "/#features", label: t("landing.nav.features") },
        { href: "/#faq", label: t("landing.nav.faq") },
        { href: "/pricing", label: t("landing.nav.pricing") },
      ]
    : [
        ...LINKS.map((link) => ({
          href: `${homePrefix}${link.href}`,
          label: t(link.labelKey),
        })),
        { href: "/pricing", label: t("landing.nav.pricing") },
      ];

  const currentFor = (href: string) => {
    if (pricingPage && href === "/pricing") return "page" as const;
    if (activeSection && href === activeSection) return "true" as const;
    return undefined;
  };

  return (
    <header className={`landing-nav ${scrolled || menuOpen ? "landing-nav--scrolled" : ""}`}>
      <div className="landing-container">
        <div className="landing-nav-bar">
          <Link href="/" className="landing-brand" aria-label="Kaify AI">
            <KaifyMark size={17} />
          </Link>

          <nav aria-label={t("landing.nav.label")} className="landing-nav-links hidden lg:flex">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="landing-nav-link"
                aria-current={currentFor(link.href)}
              >
                {link.label}
              </Link>
            ))}
          </nav>

          <div className="landing-nav-actions">
            <LandingLangSelect className="hidden lg:block" />
            {!isLoading && isAuthenticated ? (
              <LandingAccountMenu snapshot={snapshot} />
            ) : !isLoading && !isAuthenticated ? (
              <Link href="/login?mode=signin" prefetch={false} className="landing-nav-signin">
                {t("landing.nav.login")}
              </Link>
            ) : null}
            <span className="landing-magnet" data-magnetic>
              <Link
                href={primaryCtaHref}
                prefetch={false}
                aria-disabled={isLoading}
                className={`landing-btn landing-btn--primary landing-nav-cta shrink-0 text-sm ${
                  isLoading ? "pointer-events-none opacity-60" : ""
                }`}
              >
                {primaryCtaLabel}
              </Link>
            </span>
            <button
              ref={toggleRef}
              type="button"
              className="landing-menu-toggle lg:hidden"
              aria-expanded={menuOpen}
              aria-controls="landing-mobile-menu"
              aria-label={menuOpen ? t("landing.nav.close") : t("landing.nav.menu")}
              onClick={() => setMenuOpen((open) => !open)}
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </div>

      {menuOpen ? (
        <div
          id="landing-mobile-menu"
          ref={menuRef}
          className="landing-mobile-menu lg:hidden"
          data-lenis-prevent
        >
          <nav aria-label={t("landing.nav.label")} className="flex flex-col px-4 py-3">
            {navLinks.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className="landing-mobile-link"
                aria-current={currentFor(link.href)}
                onClick={() => setMenuOpen(false)}
              >
                {link.label}
              </Link>
            ))}
            {!isAuthenticated ? (
              <Link
                href="/login?mode=signin"
                prefetch={false}
                className="landing-mobile-link"
                onClick={() => setMenuOpen(false)}
              >
                {t("landing.nav.login")}
              </Link>
            ) : null}
            <div className="mt-4 px-1 pb-2">
              <p className="mb-2 text-sm font-semibold text-zinc-400">
                {t("landing.nav.language")}
              </p>
              <LandingLangSelect />
            </div>
          </nav>
        </div>
      ) : null}
    </header>
  );
}
