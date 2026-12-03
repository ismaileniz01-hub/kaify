/**
 * Signup proves the email at the start: a typed email gets its code right
 * after the email step, Apple/Google sign the user in directly, and there is
 * no code at the end of the profile.
 */
import { readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

describe("signup verifies the email first", () => {
  const wizard = read("components/auth/SignupWizard.tsx");
  const flow = wizard.match(/const FULL_FLOW[\s\S]*?\];/)?.[0] ?? "";
  const steps = [...flow.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);

  it("asks for the code right after the email step", () => {
    expect(steps.slice(0, 3)).toEqual(["email", "verify", "about"]);
    expect(steps.at(-1)).toBe("nutrition");
  });

  it("does not send a code when the profile is finished", () => {
    const nutrition = wizard.slice(wizard.indexOf('if (currentStep === "nutrition")'));
    expect(nutrition.slice(0, 400)).not.toContain("sendAccountCode");
  });

  it("keeps the Apple/Google session instead of asking for a code", () => {
    expect(read("app/auth/social-complete/page.tsx")).not.toMatch(/signOut\(/);
    expect(wizard).toMatch(/requestProviderEmail\(provider\)[\s\S]{0,600}afterSignIn\(\)/);
  });
});
