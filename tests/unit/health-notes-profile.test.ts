/**
 * Sign-up allergies and health notes: editable from the profile, encrypted
 * at rest, and never read as "none" when they cannot be decrypted.
 */
import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  updates: [] as Record<string, unknown>[],
  consentChecks: 0,
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: vi.fn() }));
vi.mock("@/lib/services/consent.service", async (orig) => ({
  ...(await orig<object>()),
  assertConsent: async () => {
    db.consentChecks += 1;
  },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    from: () => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: async () => ({ data: [], error: null }),
        update: (payload: Record<string, unknown>) => {
          db.updates.push(payload);
          db.profile = { ...db.profile, ...payload };
          return query;
        },
        single: async () => ({ data: db.profile, error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
      };
      return query;
    },
  }),
}));

import { getOwnProfile, updateOwnProfile } from "@/lib/services/profile.service";
import {
  decryptSafetyField,
  encryptField,
  isEncryptedValue,
  resetFieldCryptoCacheForTests,
  UNREADABLE_SAFETY_VALUE,
} from "@/lib/security/field-crypto";
import { profileUpdateSchema } from "@/lib/validations/profile.schema";

describe("health notes on the own profile", () => {
  beforeEach(() => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${randomBytes(32).toString("base64")}`);
    vi.stubEnv("DATA_ENCRYPTION_KEYS_PREVIOUS", "");
    resetFieldCryptoCacheForTests();
    db.profile = { id: "u1", tier: "pro", tier_started_at: null, disliked_foods: "brokoli" };
    db.updates = [];
    db.consentChecks = 0;
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    resetFieldCryptoCacheForTests();
  });

  it("the schema accepts the three notes and nothing else new", () => {
    expect(
      profileUpdateSchema.safeParse({ allergies: "fıstık", healthConditions: "astım", dislikedFoods: "" }).success,
    ).toBe(true);
    expect(profileUpdateSchema.safeParse({ allergies: "x".repeat(501) }).success).toBe(false);
    expect(profileUpdateSchema.safeParse({ healthNotes: {} }).success).toBe(false);
  });

  it("stores allergies and health conditions encrypted and returns them readable", async () => {
    const out = await updateOwnProfile("u1", { allergies: "fıstık, kivi", healthConditions: "astım" });
    const written = db.updates.at(-1)!;
    expect(isEncryptedValue(written.allergies)).toBe(true);
    expect(isEncryptedValue(written.health_conditions)).toBe(true);
    expect(out.healthNotes).toEqual({ allergies: "fıstık, kivi", healthConditions: "astım", dislikedFoods: "brokoli" });
    expect(db.consentChecks).toBe(1);
  });

  it("an empty note clears it", async () => {
    await updateOwnProfile("u1", { allergies: "" });
    expect(db.updates.at(-1)!.allergies).toBeNull();
  });

  it("health notes are only on the screen that asks for them", async () => {
    db.profile = { ...db.profile, allergies: encryptField("fıstık", "profiles.allergies") };
    const session = await getOwnProfile("u1", { signAvatar: false });
    expect(session.healthNotes).toBeUndefined();
    const edit = await getOwnProfile("u1", { signAvatar: false, includeHealthNotes: true });
    expect(edit.healthNotes?.allergies).toBe("fıstık");
  });
});

describe("decryptSafetyField", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    resetFieldCryptoCacheForTests();
  });

  it("passes plaintext (rows from before encryption) through", () => {
    expect(decryptSafetyField("fıstık", "profiles.allergies")).toBe("fıstık");
    expect(decryptSafetyField("", "profiles.allergies")).toBeNull();
    expect(decryptSafetyField(null, "profiles.allergies")).toBeNull();
  });

  it("never turns an unreadable allergy into no allergy", () => {
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k1:${randomBytes(32).toString("base64")}`);
    resetFieldCryptoCacheForTests();
    const stored = encryptField("fıstık", "profiles.allergies");
    vi.stubEnv("DATA_ENCRYPTION_KEY", `k2:${randomBytes(32).toString("base64")}`);
    resetFieldCryptoCacheForTests();
    expect(decryptSafetyField(stored, "profiles.allergies")).toBe(UNREADABLE_SAFETY_VALUE);
  });
});
