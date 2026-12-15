import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  status: null as string | null,
  statusReads: 0,
  updatedAt: "",
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: async () => {
          if (table === "creem_subscriptions") db.statusReads += 1;
          return { data: db.status ? [{ status: db.status, updated_at: db.updatedAt }] : [], error: null };
        },
        single: async () => ({ data: db.profile, error: null }),
        maybeSingle: async () => ({ data: null, error: null }),
      };
      return query;
    },
  }),
}));

import { getOwnProfile } from "@/lib/services/profile.service";

const read = () => getOwnProfile("u1", { signAvatar: false });

describe("subscriptionCanceled on the own profile", () => {
  beforeEach(() => {
    db.profile = { id: "u1", tier: null, tier_started_at: "2026-01-01T00:00:00Z" };
    db.status = null;
    db.statusReads = 0;
    db.updatedAt = new Date().toISOString();
  });

  it.each([
    ["canceled", true, false],
    ["expired", false, true],
    ["unpaid", false, true],
    ["refunded", false, false],
    ["disputed", false, false],
    [null, false, false],
  ])("last subscription %s -> canceled %s, payment issue %s", async (status, canceled, paymentIssue) => {
    db.status = status;
    expect(await read()).toMatchObject({ subscriptionCanceled: canceled, paymentIssue });
  });

  it("an expired plan Creem gave up on is over, so the member can buy again", async () => {
    db.status = "expired";
    db.updatedAt = new Date(Date.now() - 31 * 86_400_000).toISOString();
    expect(await read()).toMatchObject({ subscriptionCanceled: false, paymentIssue: false });
  });

  it("asks only for members whose plan was taken away", async () => {
    db.profile = { ...db.profile, tier: "pro" };
    await read();
    db.profile = { id: "u1", tier: null, tier_started_at: null };
    await read();
    expect(db.statusReads).toBe(0);
  });
});
