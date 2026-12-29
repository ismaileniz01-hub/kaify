import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { PRIVACY_DOCUMENT } from "@/lib/legal/documents/privacy";

/**
 * K-064: the privacy policy's recipients list named Vercel (no longer our
 * host) and left out Railway, Sender.net, Firebase and reCAPTCHA, all of
 * which receive personal data. Each entry below ties a
 * provider to evidence in the code; if the code uses it, the policy must name it.
 */
const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");
const pkg = JSON.parse(read("package.json")) as { dependencies: Record<string, string> };

const recipients = (() => {
  const section = PRIVACY_DOCUMENT.sections.find((s) => s.id === "recipients");
  if (!section) throw new Error("recipients section missing");
  return section.blocks
    .flatMap((b) => ("items" in b ? b.items : []))
    .join("\n");
})();

const PROVIDERS: { name: RegExp; usedInCode: () => boolean }[] = [
  { name: /Supabase/, usedInCode: () => "@supabase/supabase-js" in pkg.dependencies },
  { name: /Railway/, usedInCode: () => existsSync(join(ROOT, "railway.json")) },
  { name: /Gemini/, usedInCode: () => existsSync(join(ROOT, "lib/ai/gemini.client.ts")) },
  { name: /Anthropic/, usedInCode: () => "@anthropic-ai/sdk" in pkg.dependencies },
  { name: /Sentry/, usedInCode: () => "@sentry/nextjs" in pkg.dependencies },
  { name: /Upstash/, usedInCode: () => "@upstash/redis" in pkg.dependencies },
  { name: /Creem/, usedInCode: () => existsSync(join(ROOT, "app/api/webhooks/creem")) },
  { name: /Sender\.net/, usedInCode: () => read("lib/services/account-erasure.service.ts").includes("sender.net") },
  { name: /reCAPTCHA/, usedInCode: () => read("app/api/auth/otp/send/route.ts").includes("ecaptcha") },
  {
    name: /Firebase Cloud Messaging/,
    usedInCode: () => "firebase-admin" in pkg.dependencies,
  },
];

describe("privacy policy recipients match the providers in the code (K-064)", () => {
  it.each(PROVIDERS.map((p) => [p.name.source, p] as const))("names %s", (_label, p) => {
    expect(p.usedInCode()).toBe(true);
    expect(recipients).toMatch(p.name);
  });

  it("names Paddle only as a past payment processor (removed 2026-12)", () => {
    expect("@paddle/paddle-js" in pkg.dependencies).toBe(false);
    expect(recipients).toMatch(/Paddle — processed payments made before December 2026[^"]*no longer used/);
    expect(recipients).not.toMatch(/ProfitWell|Paddle.js/);
  });

  it("does not list Vercel as the host", () => {
    expect(existsSync(join(ROOT, "railway.json"))).toBe(true);
    expect(recipients).not.toMatch(/Vercel/);
  });

  it("names DeepSeek and China only as past processing (removed 2026-12)", () => {
    expect(existsSync(join(ROOT, "lib/ai/deepseek.client.ts"))).toBe(false);
    expect(recipients).toMatch(/DeepSeek — [^\n]*until December 2026[^\n]*no longer used/);
    const transfers = PRIVACY_DOCUMENT.sections.find((s) => s.id === "transfers");
    expect(JSON.stringify(transfers)).toMatch(/Until December 2026[^.]*China/);
  });
});
