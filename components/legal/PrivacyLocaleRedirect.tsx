"use client";

import Link from "next/link";
import { useLang } from "@/lib/lang-context";

/**
 * TR users see the global Privacy Policy (English primary) plus a link to the
 * Turkish KVKK regional module. Do not replace the full policy with KVKK-only text.
 */
export function PrivacyLocaleRedirect() {
  const { lang } = useLang();
  if (lang !== "tr") return null;

  return (
    <p className="mb-6 rounded-xl border border-violet-500/20 bg-violet-500/10 px-4 py-3 text-sm text-zinc-200">
      Türkçe KVKK özeti için{" "}
      <Link href="/kvkk" className="font-medium text-violet-300 underline">
        /kvkk
      </Link>{" "}
      sayfasına bakın. Birincil gizlilik metni İngilizcedir (aşağıda).
    </p>
  );
}
