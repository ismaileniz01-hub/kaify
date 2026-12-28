/** Admin panel: finding a member and reading one account without health data. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { getUserDetail, listUsers } from "@/lib/services/admin.service";

const ID = "00000000-0000-4000-8000-0000000000a1";
const row = {
  id: ID,
  display_name: "Ada",
  role: "user",
  tier: null,
  onboarding_status: "ACTIVE",
  referral_code: "ADA7",
  created_at: "2026-12-01T00:00:00Z",
  billing_cycle: "monthly",
  tier_started_at: null,
  tier_expires_at: null,
  country_code: "TR",
  locale: "tr",
  last_meaningful_activity_at: null,
};
const missing = { data: null, error: { message: "function not found", code: "PGRST202" } };

beforeEach(() => db.reset());

describe("listUsers", () => {
  it("shows an account without a plan as having none", async () => {
    db.queue("profiles:select", { data: [row], error: null });
    const page = await listUsers({ limit: 30, offset: 0 });
    expect(page.items[0]).toMatchObject({ displayName: "Ada", tier: null });
    expect(db.callsTo("admin_search_users")).toHaveLength(0);
  });

  it("searches through the database function", async () => {
    db.queue("rpc:admin_search_users", { data: [{ id: ID }], error: null });
    db.queue("profiles:select", { data: [row], error: null });
    const page = await listUsers({ limit: 30, offset: 0, query: " ada@example.com " });
    expect(page.items).toHaveLength(1);
    expect(db.callsTo("admin_search_users")[0]!.payload).toMatchObject({ p_query: "ada@example.com" });
    expect(filterValue(db.callsTo("profiles", "select")[0]!, "in", "id")).toEqual([ID]);
  });

  it("returns nothing for no match, without listing everybody", async () => {
    db.queue("rpc:admin_search_users", { data: [], error: null });
    expect((await listUsers({ limit: 30, offset: 0, query: "zz" })).items).toEqual([]);
    expect(db.callsTo("profiles", "select")).toHaveLength(0);
  });

  it("falls back to names and codes before the migration, with the filter syntax removed", async () => {
    db.queue("rpc:admin_search_users", missing);
    db.queue("profiles:select", { data: [], error: null });
    await listUsers({ limit: 30, offset: 0, query: 'a),role.eq."admin' });
    const filter = String(db.callsTo("profiles", "select")[0]!.filters.find(([name]) => name === "or")![1]);
    expect(filter.split(",")).toHaveLength(2);
    expect(filter).not.toMatch(/[()"]/);
  });
});

describe("getUserDetail", () => {
  it("reads plan and activity but no health columns", async () => {
    db.setAuthUser(ID, "ada@example.com");
    db.queue("profiles:select", { data: row, error: null });
    db.queue("user_streaks:select", {
      data: { current_streak: 4, longest_streak: 9, freezie_balance: 1 },
      error: null,
    });
    const user = await getUserDetail(ID);
    expect(user).toMatchObject({ email: "ada@example.com", currentStreak: 4, gems: 0, supportTicketId: null });
    expect(db.callsTo("profiles", "select")[0]!.columns).not.toMatch(/\*|health|allerg|weight|height|birth|gender/);
  });

  it("says when there is no such account", async () => {
    await expect(getUserDetail(ID)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
