import type { ReactNode } from "react";
import { cookies, headers } from "next/headers";
import { LANG_COOKIE, langFromRequest } from "@/lib/i18n/request-lang";
import { PageLanguage } from "./PageLanguage";

/** Sign-in and sign-up render per request, so they can ask for the reader's language there. */
export async function RequestLanguage({ children }: { children: ReactNode }) {
  const [jar, head] = [await cookies(), await headers()];
  const lang = langFromRequest(jar.get(LANG_COOKIE)?.value, head.get("accept-language"));
  if (lang === "en") return children;
  return (
    <PageLanguage lang={lang} page="auth" nonce={head.get("x-nonce") ?? undefined}>
      {children}
    </PageLanguage>
  );
}
