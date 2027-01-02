"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang-context";

/** Turkish readers get a link to the KVKK notice above the full policy. */
export function PrivacyLocaleRedirect() {
  const { lang } = useLang();
  if (lang !== "tr") return null;

  return (
    <p className="mb-6 rounded-xl border border-violet-500/20 bg-violet-500/10 px-4 py-3 text-sm text-zinc-200">
      6698 sayılı Kanun kapsamındaki aydınlatma metni için{" "}
      <Link href="/kvkk" className="font-medium text-violet-300 underline">
        KVKK sayfasına
      </Link>{" "}
      bakın.
    </p>
  );
}
