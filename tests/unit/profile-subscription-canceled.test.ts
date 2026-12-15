import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({
  profile: {} as Record<string, unknown>,
  status: null as string | null,
  statusReads: 0,
}));

vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: async () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: () => query,
        limit: () => query,
        single: async () => ({ data: db.profile, error: null }),
        maybeSingle: async () => {
          if (table === "creem_subscriptions") db.statusReads += 1;
          return { data: db.status ? { status: db.status } : null, error: null };
        },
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
  });

  it.each([
    ["canceled", true],
    ["expired", false],
    ["unpaid", false],
    ["refunded", false],
    ["disputed", false],
    [null, false],
  ])("last subscription %s -> %s", async (status, expected) => {
    db.status = status;
    expect((await read()).subscriptionCanceled).toBe(expected);
  });

  it("asks only for members whose plan was taken away", async () => {
    db.profile = { ...db.profile, tier: "pro" };
    await read();
    db.profile = { id: "u1", tier: null, tier_started_at: null };
    await read();
    expect(db.statusReads).toBe(0);
  });
});
