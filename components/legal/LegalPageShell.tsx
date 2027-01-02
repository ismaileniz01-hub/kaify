"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useLang } from "@/lib/lang-context";
import { KaifyMark } from "@/components/brand/KaifyMark";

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

export function LegalPageShell({
  title,
  titleKey,
  subtitle,
  contentLang,
  children,
}: LegalPageShellProps) {
  const { t } = useLang();
  const resolvedTitle = titleKey ? t(titleKey) : title;

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100">
      <header className="border-b border-white/10 bg-zinc-950/90 backdrop-blur">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-4">
          <Link href="/" className="inline-flex min-h-11 items-center text-zinc-300 hover:text-white" aria-label="Kaify AI">
            <KaifyMark size={12} />
          </Link>
          {/* K-084: wraps instead of overflowing 360px screens. */}
          <nav
            aria-label={t("legal.nav_label")}
            className="flex min-w-0 flex-wrap gap-x-4 text-xs sm:gap-y-1 text-zinc-400"
          >
            <Link href="/terms" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.terms")}
            </Link>
            <Link href="/privacy" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.privacy")}
            </Link>
            <Link href="/refund" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.refund")}
            </Link>
            <Link href="/cookies" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.cookies")}
            </Link>
            <Link href="/kvkk" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.kvkk")}
            </Link>
            <Link href="/disclaimer" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.disclaimer")}
            </Link>
            <Link href="/delete-account" prefetch={false} className="inline-flex min-h-11 items-center hover:text-zinc-300 sm:min-h-6">
              {t("legal.delete_account")}
            </Link>
          </nav>
        </div>
      </header>
      <main lang={contentLang} className="mx-auto max-w-3xl break-words px-4 py-8">
        <h1 className="text-3xl font-bold tracking-tight">{resolvedTitle}</h1>
        {subtitle && (
          <p lang={contentLang ?? "en"} className="mt-2 text-sm text-zinc-400">
            {subtitle}
          </p>
        )}
        <div className="mt-8">{children}</div>
      </main>
    </div>
  );
}
