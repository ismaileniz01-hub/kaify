/**
 * K-136: the hero Kai image showed a faint rectangle (low-alpha noise under a
 *        large drop-shadow); the fixed reCAPTCHA badge covered consent text.
 * K-120: product pages loaded the unused light-theme stylesheet.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("hero image and reCAPTCHA badge (K-136)", () => {
  it("the hero image has no faint alpha noise around Kai", async () => {
    const input = readFileSync(join(process.cwd(), "public/avatars/kai-level-2.webp"));
    const { data } = await sharp(input).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    let faint = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0 && data[i] < 16) faint += 1;
    expect(faint).toBeLessThan(200);
  });

  it("the reCAPTCHA badge sits inline, not fixed over the form", () => {
    expect(read("components/security/InvisibleRecaptcha.tsx")).toMatch(/size="invisible" badge="inline"/);
  });

  it("Google's script waits for the sign-in intro, but never for the visitor", () => {
    const login = read("components/auth/KaiEmailLogin.tsx");
    expect(login.match(/<InvisibleRecaptcha captchaRef=\{captchaRef\} defer=\{!captchaOn\} \/>/g)?.length).toBe(2);
    expect(login).toContain("useLateCaptcha(");
    expect(read("components/auth/SignupWizard.tsx") + read("components/auth/SignupVerifyStep.tsx")).toContain(
      "useLateCaptcha(",
    );
    expect(read("components/kai-stage/use-late-captcha.ts")).toContain('["focusin", "pointerdown", "keydown"]');
  });
});

describe("no dead stylesheet on product pages (K-120)", () => {
  it("does not import light-theme.css while the light theme is off", () => {
    expect(read("lib/theme-context.tsx")).toMatch(/export const LIGHT_THEME_ENABLED = false;/);
    expect(read("app/(app)/layout.tsx")).not.toMatch(/import "\.\.\/light-theme\.css";/);
  });
});
