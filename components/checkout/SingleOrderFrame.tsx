"use client";

import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowLeft } from "lucide-react";
import { KaifyMark } from "@/components/brand/KaifyMark";
import { useLang } from "@/lib/lang-context";
import styles from "./checkout.module.css";

/** The checkout page's look around one card: the trial order, or the way back from paying. */
export function SingleOrderFrame({ kai, back = true, children }: { kai: string; back?: boolean; children: ReactNode }) {
  const { t } = useLang();
  return (
    <div className={styles.page}>
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between px-4 pt-6 sm:px-8">
        <Link href="/" className="flex items-center text-white" aria-label="Kaify AI">
          <KaifyMark size={15} />
        </Link>
        {back ? <Link
          href="/pricing"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-zinc-300 transition hover:text-white"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden />
          {t("checkout.back")}
        </Link> : null}
      </header>
      <main className="mx-auto max-w-md px-4 pb-16 pt-6">
        <Image src={kai} alt={t("checkout.kai_alt")} width={503} height={512} priority className="mx-auto h-auto w-44" />
        <section className={`${styles.card} -mt-3`}>
          <div className={`${styles.cardInner} p-6 sm:p-7`}>{children}</div>
        </section>
      </main>
    </div>
  );
}
