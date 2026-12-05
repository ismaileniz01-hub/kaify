"use client";

import Image from "next/image";
import Link from "next/link";
import { useLang } from "@/lib/lang-context";
import { CookiePreferencesButton } from "@/components/consent/CookiePreferencesButton";
import { isSupporterPackEnabled } from "@/lib/billing/paddle-config";

export function LandingFooter() {
  const { t } = useLang();

  return (
    <footer className="landing-footer">
      <div className="landing-container flex flex-col items-center justify-between gap-6 py-12 md:flex-row">
        <div className="flex items-center gap-3">
          <Image
            src="/kaify-logo.png"
            alt="Kaify Ai"
            width={36}
            height={36}
            className="h-9 w-9 rounded-lg object-cover"
          />
          <span className="text-sm font-semibold tracking-[0.1em] text-zinc-400">
            Kaify Ai © 2026
          </span>
        </div>

        <nav className="flex flex-wrap items-center justify-center gap-6 text-sm text-zinc-500">
          <Link href="/#about" className="transition hover:text-white">
            {t("landing.nav.about")}
          </Link>
          <Link href="/#coaches" className="transition hover:text-white">
            {t("landing.nav.coaches")}
          </Link>
          <Link href="/#features" className="transition hover:text-white">
            {t("landing.nav.features")}
          </Link>
          <Link href="/#faq" className="transition hover:text-white">
            {t("landing.nav.faq")}
          </Link>
          <Link href="/pricing" className="transition hover:text-white">
            {t("landing.nav.pricing")}
          </Link>
          {isSupporterPackEnabled() ? (
            <Link
              href="/pricing#supporter"
              className="font-semibold text-rose-300 transition hover:text-rose-200"
            >
              {t("landing.nav.support_us")}
            </Link>
          ) : null}
          <Link href="/privacy" className="transition hover:text-white">
            {t("legal.privacy")}
          </Link>
          <Link href="/refund" className="transition hover:text-white">
            {t("legal.refund")}
          </Link>
          <Link href="/terms" className="transition hover:text-white">
            {t("legal.terms")}
          </Link>
          <Link href="/cookies" className="transition hover:text-white">
            {t("legal.cookies")}
          </Link>
          <CookiePreferencesButton className="transition hover:text-white" />
          <Link href="/disclaimer" className="transition hover:text-white">
            {t("legal.disclaimer")}
          </Link>
          <Link href="/kvkk" className="transition hover:text-white">
            {t("legal.kvkk")}
          </Link>
          <Link href="/delete-account" className="transition hover:text-white">
            {t("legal.delete_account")}
          </Link>
        </nav>

        <p className="text-xs text-zinc-600">{t("landing.hero.eyebrow")}</p>
      </div>
    </footer>
  );
}
