import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { PageLanguage } from "@/components/i18n/PageLanguage";
import { LANG_COOKIE, langFromRequest } from "@/lib/i18n/request-lang";
import "../styles/fonts.css";

/**
 * Unknown addresses are rendered per request. The prerendered not-found page
 * has no CSP nonce, so its scripts never ran: it stayed English, and members
 * were sent to the home page instead of back into the app.
 */
export default async function MissingLayout({ children }: { children: ReactNode }) {
  const [jar, sent] = await Promise.all([cookies(), headers()]);
  const lang = langFromRequest(jar.get(LANG_COOKIE)?.value, sent.get("accept-language"));
  return (
    <PageLanguage lang={lang} page="missing" nonce={sent.get("x-nonce") ?? undefined}>
      {children}
    </PageLanguage>
  );
}
