import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { componentSource } from "../helpers/source";

const FORMS = [
  "components/onboarding/OnboardingProfileForm.tsx",
  "components/auth/SignupWizard.tsx",
  "components/auth/KaiEmailLogin.tsx",
  "components/auth/StepUpChallenge.tsx",
] as const;

describe("auth/onboarding form a11y (A11Y-006)", () => {
  it.each(FORMS)("%s associates labels via htmlFor or wrapping label+id", (rel) => {
    const src = componentSource(rel);
    expect(src.includes("htmlFor") || src.includes("htmlfor")).toBe(true);
    expect(src).toMatch(/aria-invalid|ariaInvalid/);
  });

  it("personal details in Settings label their fields and mark a wrong one", () => {
    expect(componentSource("components/settings/SettingsKit.tsx")).toContain("htmlFor={id}");
    const page = componentSource("app/(app)/settings/profile/page.tsx");
    expect(page).toContain("aria-invalid");
    expect(page).toContain("aria-describedby");
  });

  it("the sign-in card does not mount a duplicate OTP text input", () => {
    const src = readFileSync(
      join(process.cwd(), "components/auth/KaiEmailLogin.tsx"),
      "utf8",
    );
    expect(src).toContain("OtpDigitInput");
    // The legacy full-width code input under the digit group must be gone.
    expect(src).not.toMatch(
      /OtpDigitInput[\s\S]*?<input[\s\S]*?autoComplete="one-time-code"/,
    );
  });

  it("OnboardingProfileForm wires aria-describedby for errors/hints", () => {
    const src = readFileSync(
      join(process.cwd(), "components/onboarding/OnboardingProfileForm.tsx"),
      "utf8",
    );
    expect(src).toContain("aria-describedby");
    expect(src).toContain("htmlFor");
  });
});
