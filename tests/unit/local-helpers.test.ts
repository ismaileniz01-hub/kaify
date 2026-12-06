import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => (map.has(k) ? map.get(k)! : null),
    setItem: (k: string, v: string) => void map.set(k, String(v)),
    removeItem: (k: string) => void map.delete(k),
    clear: () => map.clear(),
  };
}

beforeEach(() => {
  vi.stubGlobal("localStorage", memoryStorage());
  vi.stubGlobal("window", { location: { search: "" } });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("freezie", () => {
  it("claims one freezie per 7-day milestone, once", async () => {
    const f = await import("@/lib/freezie");
    expect(f.getFreezieBalance()).toBe(0);
    expect(f.claimFreezie(6)).toBe(false);
    expect(f.claimFreezie(0)).toBe(false);
    expect(f.claimFreezie(7)).toBe(true);
    expect(f.claimFreezie(7)).toBe(false);
    expect(f.claimFreezie(14)).toBe(true);
    expect(f.getFreezieBalance()).toBe(2);
    expect(f.getFreezieMilestones(15)).toEqual([7, 14]);
  });

  it("syncs a non-negative whole balance from the server", async () => {
    const f = await import("@/lib/freezie");
    f.syncFreezieBalanceFromServer(3.7);
    expect(f.getFreezieBalance()).toBe(3);
    f.syncFreezieBalanceFromServer(-2);
    expect(f.getFreezieBalance()).toBe(0);
  });

  it("protects a broken streak with a freezie, otherwise resets it", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 1, 12));
    const f = await import("@/lib/freezie");

    // First visit and same-day visit keep the streak.
    expect(f.autoProtectStreak(5)).toEqual({ newStreak: 5, freezieUsed: false });
    expect(f.autoProtectStreak(5)).toEqual({ newStreak: 5, freezieUsed: false });

    // Next day: fine.
    vi.setSystemTime(new Date(2026, 11, 2, 12));
    expect(f.autoProtectStreak(6)).toEqual({ newStreak: 6, freezieUsed: false });

    // Skipped a day with a freezie: kept, freezie spent.
    f.syncFreezieBalanceFromServer(1);
    vi.setSystemTime(new Date(2026, 11, 4, 12));
    expect(f.autoProtectStreak(6)).toEqual({ newStreak: 6, freezieUsed: true });
    expect(f.getFreezieBalance()).toBe(0);

    // Skipped again with none left: reset to 1.
    vi.setSystemTime(new Date(2026, 11, 7, 12));
    expect(f.autoProtectStreak(6)).toEqual({ newStreak: 1, freezieUsed: false });

    f.updateLastVisit();
    expect(localStorage.getItem("kaify-streak-last-visit")).toBe(new Date(2026, 11, 7, 12).toDateString());
  });

  it("reports no balance on the server", async () => {
    vi.unstubAllGlobals();
    const f = await import("@/lib/freezie");
    expect(f.getFreezieBalance()).toBe(0);
    expect(() => f.syncFreezieBalanceFromServer(4)).not.toThrow();
  });
});

describe("referral", () => {
  it("captures a valid ?ref= code and ignores bad ones", async () => {
    const r = await import("@/lib/referral");
    expect(r.captureReferralFromUrl("?ref=ab")).toBeNull();
    expect(r.captureReferralFromUrl("?ref=" + "x".repeat(13))).toBeNull();
    expect(r.captureReferralFromUrl(new URLSearchParams("ref= kaify7 "))).toBe("KAIFY7");
    expect(r.getPendingReferral()).toBe("KAIFY7");
    (window as unknown as { location: { search: string } }).location.search = "?ref=fromurl";
    expect(r.captureReferralFromUrl()).toBe("FROMURL");
  });

  it("sets, clears and removes the pending code", async () => {
    const r = await import("@/lib/referral");
    r.setPendingReferral(" abcd ");
    expect(r.getPendingReferral()).toBe("ABCD");
    r.setPendingReferral("   ");
    expect(r.getPendingReferral()).toBeNull();
    r.setPendingReferral("wxyz");
    r.clearPendingReferral();
    expect(r.getPendingReferral()).toBeNull();
  });

  it("creates a stable six-character code without ambiguous characters", async () => {
    const r = await import("@/lib/referral");
    const code = r.getReferralCode();
    expect(code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(r.getReferralCode()).toBe(code);
  });

  it("copies and shares the code, reporting failures", async () => {
    const r = await import("@/lib/referral");
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
    const share = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("cancel"));
    vi.stubGlobal("navigator", { clipboard: { writeText }, share });
    expect(await r.copyReferralCode()).toBe(true);
    expect(await r.copyReferralCode()).toBe(false);
    expect(await r.shareReferralCode()).toBe(true);
    expect(share.mock.calls[0]![0].text).toContain(r.getReferralCode());
    expect(await r.shareReferralCode()).toBe(false);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    expect(await r.shareReferralCode()).toBe(false);
  });

  it("does nothing on the server", async () => {
    vi.unstubAllGlobals();
    const r = await import("@/lib/referral");
    expect(r.captureReferralFromUrl("?ref=abcd")).toBeNull();
    expect(r.getPendingReferral()).toBeNull();
    expect(r.getReferralCode()).toBe("......");
    expect(() => {
      r.setPendingReferral("abcd");
      r.clearPendingReferral();
    }).not.toThrow();
  });
});

describe("gems", () => {
  it("earns, spends and refuses to overspend", async () => {
    const g = await import("@/lib/gems");
    let state = g.DEFAULT_GEM_STATE;
    const earned = g.earnGems(state, "workout_complete");
    state = earned.state;
    expect(state.balance).toBe(5);
    expect(earned.transaction.description).toContain("+5");
    state = g.earnGems(state, "trophy_unlock", 30, "custom").state;
    expect(state).toMatchObject({ balance: 35, totalEarned: 35, totalSpent: 0 });

    const spent = g.spendGems(state, 10, "skin");
    expect(spent.success).toBe(true);
    expect(spent.state).toMatchObject({ balance: 25, totalSpent: 10 });
    const refused = g.spendGems(spent.state, 100, "too much");
    expect(refused.success).toBe(false);
    expect(refused.error).toContain("25");
    expect(refused.state).toBe(spent.state);
  });

  it("applies batches and filters by date", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 6, 15));
    const g = await import("@/lib/gems");
    const today = g.createTransaction(3, "chat_message", "today");
    const old = { ...g.createTransaction(7, "daily_login", "old"), timestamp: Date.now() - 10 * 86_400_000 };
    const spend = g.createTransaction(-2, "gem_spend", "spend");
    const state = g.applyTransactions(g.DEFAULT_GEM_STATE, [old, today, spend]);
    expect(state).toMatchObject({ balance: 8, totalEarned: 10, totalSpent: 2 });
    expect(g.getRecentTransactions(state.history, 3).map((t) => t.description)).toEqual(["spend", "today"]);
    expect(g.getTodayEarned(state.history)).toBe(3);
    expect(g.canSpend(state, 8)).toBe(true);
    expect(g.canSpend(state, 9)).toBe(false);
  });
});

describe("profile mapper", () => {
  it("normalizes legacy gender labels", async () => {
    const m = await import("@/lib/profile-mapper");
    expect(m.parseGenderInput(" Erkek ")).toBe("male");
    expect(m.parseGenderInput("kadın")).toBe("female");
    expect(m.parseGenderInput("diger")).toBe("other");
    expect(m.parseGenderInput("unknown")).toBe("prefer_not_to_say");
    expect(m.genderLabelKey("male")).toBe("profile.gender_male");
    expect(m.genderLabelKey("female")).toBe("profile.gender_female");
    expect(m.genderLabelKey(null)).toBe("profile.gender_unspecified");
    expect(m.genderLabelKey("other")).toBe("profile.gender_unspecified");
  });

  it("maps a profile to the form and back", async () => {
    const m = await import("@/lib/profile-mapper");
    const dto = {
      displayName: "",
      avatarUrl: null,
      isNatural: true,
      gender: "kadin",
      heightCm: 170,
      weightKg: 61.5,
      countryCode: "TR",
      cityName: "Izmir",
      bio: null,
    } as unknown as Parameters<typeof m.profileDtoToUserProfile>[0];
    const form = m.profileDtoToUserProfile(dto);
    expect(form).toMatchObject({
      name: "User",
      avatar: "/kaify-logo.png",
      gender: "female",
      height: "170 cm",
      weight: "61.5 kg",
      bio: "",
    });
    expect(form.location.startsWith("Izmir, ")).toBe(true);

    const update = m.userProfileToUpdateInput({ ...form, name: " Ayse ", height: "172 cm", weight: "—" }, dto);
    expect(update).toMatchObject({ displayName: "Ayse", heightCm: 172, weightKg: 61.5, cityName: "Izmir", gender: "female" });

    const bare = m.profileDtoToUserProfile({ ...dto, gender: null, heightCm: null, weightKg: null, cityName: null } as typeof dto);
    expect(bare).toMatchObject({ gender: "prefer_not_to_say", height: "—", weight: "—" });
    const noCity = m.userProfileToUpdateInput(bare, { ...dto, heightCm: null, weightKg: null } as typeof dto);
    expect(noCity).not.toHaveProperty("cityName");
    expect(noCity).not.toHaveProperty("heightCm");
  });
});
