/**
 * The cron cost snapshot: one RPC when the migration is applied, otherwise a
 * paged read of the AI usage ledger with the same totals.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase } from "../helpers/fake-supabase";

const db = createFakeSupabase();
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));

import { getCronCostSnapshot } from "@/lib/services/cost-cron.service";

describe("cron cost snapshot", () => {
  beforeEach(() => db.reset());

  it("maps the RPC snapshot to dollars and a daily average", async () => {
    db.queue("rpc:service_get_ai_cost_snapshot", {
      data: {
        today_usd_micro: 2_500_000,
        today_tokens: 1200,
        week_usd_micro: 14_000_000,
        week_distinct_days: 7,
        top_users: [{ user_id: "u1", display_name: "Ada", total_tokens: 900, estimated_usd_micro: 1_000_000 }, {}],
      },
      error: null,
    });
    expect(await getCronCostSnapshot()).toEqual({
      todayUsd: 2.5,
      todayTokens: 1200,
      avgDailyUsd: 2,
      topUsersToday: [
        { user_id: "u1", display_name: "Ada", total_tokens: 900, estimated_usd: 1 },
        { user_id: "", display_name: "Unknown", total_tokens: 0, estimated_usd: 0 },
      ],
    });
    expect(db.callsTo("ai_usage_ledger")).toHaveLength(0);
  });

  it("without the RPC, pages the ledger and names the top users", async () => {
    db.queue("rpc:service_get_ai_cost_snapshot", { data: null, error: { message: "function does not exist" } });
    db.queue(
      "ai_usage_ledger:select",
      {
        data: [
          { user_id: "u1", total_tokens: 100, estimated_usd_micro: 1_000_000 },
          { user_id: "u2", total_tokens: 300, estimated_usd_micro: 500_000 },
          { user_id: "u1", total_tokens: 50, estimated_usd_micro: 0 },
          { user_id: null, total_tokens: 10, estimated_usd_micro: null },
        ],
        error: null,
      },
      {
        data: [
          { estimated_usd_micro: 3_000_000, created_at: "2026-12-01T10:00:00Z" },
          { estimated_usd_micro: 1_000_000, created_at: "2026-12-02T10:00:00Z" },
        ],
        error: null,
      },
    );
    db.queue("profiles:select", { data: [{ id: "u2", display_name: "Bo" }], error: null });
    const snap = await getCronCostSnapshot();
    expect(snap).toMatchObject({ todayUsd: 1.5, todayTokens: 460, avgDailyUsd: 2 });
    expect(snap.topUsersToday).toEqual([
      { user_id: "u2", display_name: "Bo", total_tokens: 300, estimated_usd: 0.5 },
      { user_id: "u1", display_name: "Unknown", total_tokens: 150, estimated_usd: 1 },
    ]);
  });

  it("a ledger read error is thrown", async () => {
    db.queue("rpc:service_get_ai_cost_snapshot", () => {
      throw new Error("network");
    });
    db.queue("ai_usage_ledger:select", { data: null, error: { message: "denied" } });
    await expect(getCronCostSnapshot()).rejects.toMatchObject({ message: "denied" });
  });
});
