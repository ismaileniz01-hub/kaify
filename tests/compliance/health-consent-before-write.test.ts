import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

/**
 * K-065: onboarding (weight, height, health conditions), step sync, workout
 * logs and meal confirmations were stored before — or without — the user's
 * explicit health + AI consent (GDPR Art. 9, KVKK m.6). Every such write now
 * needs AI_HEALTH consent on the server, and the forms record it first.
 */
const ROOT = process.cwd();
const read = (p: string) => readFileSync(join(ROOT, p), "utf8");

// The route-level checks run the real routes now:
// tests/compliance/health-consent-routes.test.ts (K-053).

const assertConsent = vi.hoisted(() => vi.fn());
const fromSpy = vi.hoisted(() => vi.fn());

vi.mock("@/lib/services/consent.service", () => ({ assertConsent }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({ from: fromSpy }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ from: fromSpy }),
}));

describe("profile body measurements need health consent (K-065)", () => {
  beforeEach(() => {
    assertConsent.mockReset();
    fromSpy.mockReset();
    fromSpy.mockImplementation(() => {
      throw new Error("database reached");
    });
  });

  it("refuses a weight update without consent before touching the database", async () => {
    assertConsent.mockRejectedValue(Object.assign(new Error("consent"), { code: "FORBIDDEN" }));
    const { updateOwnProfile } = await import("@/lib/services/profile.service");
    await expect(updateOwnProfile("u1", { weightKg: 80 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
    expect(assertConsent).toHaveBeenCalledWith("u1", "ai_health");
    expect(fromSpy).not.toHaveBeenCalled();
  });

  it("checks consent for a height update too", async () => {
    assertConsent.mockRejectedValue(Object.assign(new Error("consent"), { code: "FORBIDDEN" }));
    const { updateOwnProfile } = await import("@/lib/services/profile.service");
    await expect(updateOwnProfile("u1", { heightCm: 180 })).rejects.toMatchObject({
      code: "FORBIDDEN",
    });
  });

  it("does not ask for health consent to change the bio", async () => {
    const { updateOwnProfile } = await import("@/lib/services/profile.service");
    await expect(updateOwnProfile("u1", { bio: "hi" })).rejects.toThrow("database reached");
    expect(assertConsent).not.toHaveBeenCalled();
  });
});

describe("forms record health consent before posting health data (K-065)", () => {
  it.each(["components/auth/SignupWizard.tsx", "components/onboarding/OnboardingProfileForm.tsx"])(
    "%s shows the consent boxes and records consent before /api/onboarding",
    (file) => {
      const src = read(file);
      expect(src).toContain("<HealthConsentChecks");
      const consentAt = src.indexOf("await recordHealthConsent(");
      const postAt = src.indexOf('"/api/onboarding"');
      expect(consentAt).toBeGreaterThan(-1);
      expect(postAt).toBeGreaterThan(consentAt);
    },
  );

  it("the signup wizard cannot finish or skip without both boxes", () => {
    const src = read("components/auth/SignupWizard.tsx");
    expect(src).toMatch(/case "nutrition": \{\s*if \(!healthConsent \|\| !aiConsent\) return false;/);
    expect(src).toMatch(/disabled=\{busy \|\| !healthConsent \|\| !aiConsent\}/);
  });
});
