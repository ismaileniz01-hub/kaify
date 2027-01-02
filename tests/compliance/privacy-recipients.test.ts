import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { COOKIES_DOCUMENT } from "@/lib/legal/documents/cookies";
import { COOKIES_DOCUMENT_TR } from "@/lib/legal/documents/cookies-tr";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents/privacy";
import { PRIVACY_DOCUMENT_TR } from "@/lib/legal/documents/privacy-tr";
import { TERMS_DOCUMENT } from "@/lib/legal/documents/terms";
import { TERMS_DOCUMENT_TR } from "@/lib/legal/documents/terms-tr";

/**
 * K-064, changed on 2026-12-29 at the owner's wish: the public texts name the
 * groups that receive data, with purpose and place (enough for GDPR Art. 13(1)(e)
 * and KVKK), not every company. Two stay named: the AI companies, because the app
 * stores want to see who receives messages and photos, and Creem, the seller.
 * The full list lives in docs/compliance/subprocessors.md, for access requests.
 */
const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const pkg = JSON.parse(read("package.json")) as { dependencies: Record<string, string> };
const register = read("docs/compliance/subprocessors.md");
const sharing = (doc: typeof PRIVACY_DOCUMENT) => JSON.stringify(doc.sections.find((s) => s.id === "sharing"));

const PROVIDERS: { name: RegExp; group: [RegExp, RegExp]; usedInCode: () => boolean }[] = [
  { name: /Supabase/, group: [/database/, /veritabanı/], usedInCode: () => "@supabase/supabase-js" in pkg.dependencies },
  { name: /Railway/, group: [/Hosting/, /barındırma/], usedInCode: () => existsSync(join(ROOT, "railway.json")) },
  { name: /Gemini/, group: [/AI companies/, /yapay zekâ şirketleri/], usedInCode: () => existsSync(join(ROOT, "lib/ai/gemini.client.ts")) },
  { name: /Anthropic/, group: [/AI companies/, /yapay zekâ şirketleri/], usedInCode: () => "@anthropic-ai/sdk" in pkg.dependencies },
  { name: /Sentry/, group: [/error reports/, /hata raporları/], usedInCode: () => "@sentry/nextjs" in pkg.dependencies },
  { name: /Upstash/, group: [/abuse limits/, /kötüye kullanım sınırları/], usedInCode: () => "@upstash/redis" in pkg.dependencies },
  { name: /reCAPTCHA/, group: [/bot protection/, /Bot koruması/], usedInCode: () => read("app/api/auth/otp/send/route.ts").includes("ecaptcha") },
  { name: /Firebase/, group: [/notification service/, /bildirim hizmeti/], usedInCode: () => "firebase-admin" in pkg.dependencies },
  { name: /Sender\.net/, group: [/newsletter/, /bültenimizi/], usedInCode: () => read("lib/services/account-erasure.service.ts").includes("sender.net") },
  { name: /RevenueCat/, group: [/verifies them for us/, /doğrulayan bir şirket/], usedInCode: () => read(".env.example").includes("REVENUECAT") },
  { name: /Creem/, group: [/Creem/, /Creem/], usedInCode: () => existsSync(join(ROOT, "app/api/webhooks/creem")) },
];

describe("who receives data (K-064)", () => {
  it.each(PROVIDERS.map((p) => [p.name.source, p] as const))("%s is in the internal list and its group in the policy", (_label, p) => {
    expect(p.usedInCode()).toBe(true);
    expect(register).toMatch(p.name);
    expect(sharing(PRIVACY_DOCUMENT)).toMatch(p.group[0]);
    expect(sharing(PRIVACY_DOCUMENT_TR)).toMatch(p.group[1]);
  });

  it("names no technical supplier in the public texts", () => {
    const pages = [PRIVACY_DOCUMENT, PRIVACY_DOCUMENT_TR, COOKIES_DOCUMENT, COOKIES_DOCUMENT_TR, TERMS_DOCUMENT, TERMS_DOCUMENT_TR].map((d) => JSON.stringify(d));
    pages.push(read("components/legal/KvkkDisclosureContent.tsx"), read("lib/lang/en.json").match(/"cookies\.[^\n]*/g)!.join());
    for (const page of pages) {
      expect(page).not.toMatch(/Supabase|Railway|Sentry|Upstash|Vercel|Firebase|Sender\.net|DeepSeek|Paddle|RevenueCat|reCAPTCHA|Gemini|Claude|Termly/);
    }
  });

  it.each([PRIVACY_DOCUMENT, PRIVACY_DOCUMENT_TR])("says which AI companies get messages and photos", (doc) => {
    const ai = JSON.stringify(doc.sections.find((s) => s.id === "ai"));
    expect(ai).toMatch(/Anthropic/);
    expect(ai).toMatch(/Google/);
  });

  it("keeps the past transfer to China on record", () => {
    expect(sharing(PRIVACY_DOCUMENT)).toMatch(/Until December 2026[^.]*China/);
    expect(sharing(PRIVACY_DOCUMENT_TR)).toMatch(/Aralık 2026'ya kadar Çin/);
  });
});
