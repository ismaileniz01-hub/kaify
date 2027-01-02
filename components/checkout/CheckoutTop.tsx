"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { useLang } from "@/lib/lang-context";
import styles from "./checkout.module.css";

export function CheckoutHeader() {
  const { t } = useLang();
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 sm:px-8">
      <Link href="/" className="flex min-h-11 items-center gap-2.5 text-white" aria-label="Kaify AI">
        <KaifyMark size={15} />
      </Link>
      <Link
        href="/pricing"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3.5 text-xs font-medium text-zinc-300 transition hover:border-purple-400/40 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5 rtl:rotate-180" />
        {t("checkout.back")}
      </Link>
    </header>
  );
}

/** Headline and Kai's stage; the coaches stand on it once the plan is known. */
export function CheckoutIntro({ children }: { children?: ReactNode }) {
  const { t } = useLang();
  return (
    <section className="flex flex-col lg:sticky lg:top-8 lg:self-start">
      <h1 className="text-4xl font-bold leading-[1.05] tracking-tight sm:text-5xl">{t("checkout.headline")}</h1>
      <p className="mt-4 max-w-md text-base leading-relaxed text-zinc-300">{t("checkout.subhead")}</p>
      <div className={`${styles.stage} mt-8`}>
        <div className={styles.ring} aria-hidden />
        <div className={styles.halo} aria-hidden />
        {children}
      </div>
    </section>
  );
}

export const CHECKOUT_GRID =
  "relative z-10 mx-auto grid w-full max-w-6xl gap-10 px-4 pb-16 pt-8 sm:px-8 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:pt-14";

/**
 * What the server sends: the chosen plan stands in the address, which only the
 * browser knows, so no price is shown before it is the right one.
 */
export function CheckoutWaiting() {
  return (
    <div className={styles.page}>
      <CheckoutHeader />
      <main className={CHECKOUT_GRID} aria-busy>
        <CheckoutIntro />
      </main>
    </div>
  );
}
