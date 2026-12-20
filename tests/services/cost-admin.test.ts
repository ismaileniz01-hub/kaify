/** Operator cost views and cost alerts (admin RPCs, alert delivery). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const alerts = vi.hoisted(() => ({ sent: [] as unknown[] }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/observability/alert-webhook", () => ({
  deliverAlert: async (alert: unknown) => {
    alerts.sent.push(alert);
    return true;
  },
}));
vi.mock("@/lib/resilience/degraded-mode", () => ({ getDegradedState: async () => ({ active: true }) }));

import {
  acknowledgeCostAlert,
  createCostAlert,
  getAdminOverview,
  getCacheHitStats,
  getCacheStatsByOperation,
  getCostByUser,
  getCostSummary,
  getQuotaEvents,
  listCostAlerts,
} from "@/lib/services/cost-admin.service";

describe("cost admin service", () => {
  beforeEach(() => {
    db.reset();
    alerts.sent = [];
  });

  it("passes the window to each admin RPC and returns its rows", async () => {
    const summary = { today: { estimated_usd: 1.2, total_tokens: 900, calls: 3 } };
    db.queue("rpc:admin_get_ai_cost_summary", { data: summary, error: null });
    db.queue("rpc:admin_get_ai_cost_by_user", { data: [{ user_id: "u1" }], error: null });
    db.queue("rpc:admin_get_quota_events", { data: null, error: null });
    expect(await getCostSummary(30)).toBe(summary);
    expect(await getCostByUser(14, 5)).toEqual([{ user_id: "u1" }]);
    expect(await getQuotaEvents()).toEqual([]);
    expect(db.calls.map((c) => [c.table, c.payload])).toEqual([
      ["admin_get_ai_cost_summary", { p_days: 30 }],
      ["admin_get_ai_cost_by_user", { p_days: 14, p_limit: 5 }],
      ["admin_get_quota_events", { p_days: 7, p_limit: 30 }],
    ]);
  });

  it.each([
    ["rpc:admin_get_ai_cost_summary", () => getCostSummary()],
    ["rpc:admin_get_ai_cost_by_user", () => getCostByUser()],
    ["rpc:admin_get_quota_events", () => getQuotaEvents()],
    ["rpc:admin_get_overview_stats", () => getAdminOverview()],
    ["cost_alerts:select", () => listCostAlerts()],
    ["cost_alerts:update", () => acknowledgeCostAlert("a1")],
  ])("%s errors become INTERNAL_ERROR", async (key, run) => {
    db.queue(key, { data: null, error: { message: "boom" } });
    await expect(run()).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
  });

  it("the overview combines stats, today's cost and degraded mode", async () => {
    db.queue("rpc:admin_get_overview_stats", { data: { users_total: 10, users_active_today: 4 }, error: null });
    db.queue("rpc:admin_get_ai_cost_summary", { data: { today: { estimated_usd: 0.5, total_tokens: 70 } }, error: null });
    expect(await getAdminOverview()).toEqual({
      usersTotal: 10,
      usersActiveToday: 4,
      quotaBlocksToday: 0,
      openCostAlerts: 0,
      referralsTotal: 0,
      costTodayUsd: 0.5,
      costTodayTokens: 70,
      degradedMode: true,
    });
  });

  it("the overview still loads when the cost summary fails", async () => {
    db.queue("rpc:admin_get_overview_stats", { data: {}, error: null });
    db.queue("rpc:admin_get_ai_cost_summary", { data: null, error: { message: "no ledger" } });
    expect(await getAdminOverview()).toMatchObject({ costTodayUsd: 0, costTodayTokens: 0 });
  });

  it("lists and acknowledges alerts", async () => {
    db.queue("cost_alerts:select", { data: [{ id: "a1" }], error: null });
    expect(await listCostAlerts(5)).toEqual([{ id: "a1" }]);
    expect(db.calls[0].filters).toContainEqual(["limit", 5]);
    await acknowledgeCostAlert("a1");
    const [ack] = db.callsTo("cost_alerts", "update");
    expect(ack.payload).toEqual({ acknowledged: true });
    expect(filterValue(ack, "eq", "id")).toBe("a1");
  });

  it("a new alert is stored and delivered, even when the insert fails", async () => {
    db.queue("cost_alerts:insert", { data: null, error: null }, { data: null, error: { message: "full" } });
    const alert = { alertType: "spend_spike", severity: "warn" as const, message: "3x", metadata: { x: 1 } };
    await createCostAlert(alert);
    await createCostAlert({ ...alert, metadata: undefined });
    expect(db.callsTo("cost_alerts", "insert").map((c) => c.payload)).toEqual([
      { alert_type: "spend_spike", severity: "warn", message: "3x", metadata: { x: 1 } },
      { alert_type: "spend_spike", severity: "warn", message: "3x", metadata: null },
    ]);
    expect(alerts.sent).toHaveLength(2);
  });

  it("cache stats come from the RPC when it exists", async () => {
    db.queue("rpc:admin_get_cache_hit_stats", {
      data: { cache_hit_tokens: 40, prompt_tokens: 100, cache_ratio_percent: 40, calls_with_cache: 2 },
      error: null,
    });
    expect(await getCacheHitStats()).toEqual({
      cache_hit_tokens: 40,
      prompt_tokens: 100,
      cache_ratio_percent: 40,
      calls_with_cache: 2,
    });
  });

  it("cache stats fall back to the ledger rows", async () => {
    db.queue("rpc:admin_get_cache_hit_stats", { data: null, error: { message: "missing" } });
    db.queue("ai_usage_ledger:select", {
      data: [
        { prompt_tokens: 100, metadata: { prompt_cache_hit_tokens: 30 } },
        { prompt_tokens: 200, metadata: { prompt_cache_hit_tokens: 0 } },
        { prompt_tokens: 100, metadata: null },
        { prompt_tokens: null, metadata: { prompt_cache_hit_tokens: 10 } },
      ],
      error: null,
    });
    expect(await getCacheHitStats(3)).toEqual({
      cache_hit_tokens: 40,
      prompt_tokens: 100,
      cache_ratio_percent: 40,
      calls_with_cache: 2,
    });
  });

  it("a ledger error during the fallback returns zeros", async () => {
    db.queue("rpc:admin_get_cache_hit_stats", () => {
      throw new Error("network");
    });
    db.queue("ai_usage_ledger:select", { data: null, error: { message: "denied" } });
    expect(await getCacheHitStats()).toEqual({
      cache_hit_tokens: 0,
      prompt_tokens: 0,
      cache_ratio_percent: 0,
      calls_with_cache: 0,
    });
  });

  it("cache by operation counts Claude misses too, so a never-hit path shows", async () => {
    db.queue("ai_usage_ledger:select", {
      data: [
        { operation: "kaios_chat_stream", prompt_tokens: 6000, metadata: { prompt_cache_hit_tokens: 5400 } },
        { operation: "kaios_chat_stream", prompt_tokens: 6000, metadata: { prompt_cache_write_tokens: 5400 } },
        { operation: "synthesis", prompt_tokens: 4000, metadata: { prompt_cache_write_tokens: 3900 } },
      ],
      error: null,
    });
    expect(await getCacheStatsByOperation(7)).toEqual([
      {
        operation: "kaios_chat_stream",
        calls: 2,
        calls_with_hit: 1,
        prompt_tokens: 12000,
        cache_hit_tokens: 5400,
        cache_write_tokens: 5400,
        hit_percent: 45,
      },
      {
        operation: "synthesis",
        calls: 1,
        calls_with_hit: 0,
        prompt_tokens: 4000,
        cache_hit_tokens: 0,
        cache_write_tokens: 3900,
        hit_percent: 0,
      },
    ]);
    const select = db.calls.find((c) => c.table === "ai_usage_ledger");
    expect(select).toBeDefined();
  });

  it("cache by operation is empty on a ledger error", async () => {
    db.queue("ai_usage_ledger:select", { data: null, error: { message: "denied" } });
    expect(await getCacheStatsByOperation()).toEqual([]);
  });
});
