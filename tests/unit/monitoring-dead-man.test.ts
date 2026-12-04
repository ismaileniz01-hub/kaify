/**
 * K-059: an expected cron job that never ran was invisible, every job shared
 *        one 26 h threshold and unauthorized cron calls were not logged.
 * K-060: the public health probe said "ok" without checking anything, and
 *        alerts reached only a table.
 * K-034: the middleware's "/backup" probe block 404'd our own
 *        /api/cron/backup-verification.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { warn } = vi.hoisted(() => ({ warn: vi.fn() }));
vi.mock("@/lib/logger", () => ({
  logger: { warn, error: vi.fn(), info: vi.fn(), debug: vi.fn(), child: () => ({ warn }) },
}));

let heartbeatRows: { job_name: string; last_run_at: string; last_status: string }[] = [];
let profilesError: { message: string } | null = null;
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => ({
      select: () => ({
        order: async () => ({ data: table === "cron_job_runs" ? heartbeatRows : [], error: null }),
        limit: () => Promise.resolve({ data: [], error: profilesError }),
      }),
    }),
  }),
}));

import { getCronSnapshots, EXPECTED_CRON_JOBS } from "@/lib/services/cron-monitor.service";
import { deliverAlert, __resetAlertDedupe } from "@/lib/observability/alert-webhook";
import { isSuspiciousPath } from "@/lib/security/suspicious-paths";
import { defineCronRoute } from "@/lib/api/route-handler";
import { NextRequest } from "next/server";

const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();

beforeEach(() => {
  heartbeatRows = [];
  profilesError = null;
  warn.mockClear();
  __resetAlertDedupe();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("K-059: cron dead-man", () => {
  it("reports expected jobs that never ran and uses each job's own threshold", async () => {
    heartbeatRows = [
      { job_name: "notifications", last_run_at: hoursAgo(5), last_status: "ok" }, // hourly → late
      { job_name: "cleanup", last_run_at: hoursAgo(5), last_status: "ok" }, // daily → fine
    ];
    const jobs = await getCronSnapshots();
    const byName = new Map(jobs.map((j) => [j.jobName, j]));
    expect(byName.get("notifications")?.stale).toBe(true);
    expect(byName.get("cleanup")?.stale).toBe(false);
    expect(byName.get("backup-verification")).toMatchObject({ stale: true, neverRan: true });
    for (const name of Object.keys(EXPECTED_CRON_JOBS)) expect(byName.has(name)).toBe(true);
  });

  it("logs unauthorized cron calls", async () => {
    vi.stubEnv("CRON_SECRET", "right-secret");
    const route = defineCronRoute("/api/cron/test", async () => ({ ran: true }));
    const res = await route(
      new NextRequest("http://localhost/api/cron/test", { headers: { authorization: "Bearer wrong" } }),
    );
    expect(res.status).toBe(401);
    expect(warn).toHaveBeenCalledWith("cron unauthorized", expect.objectContaining({ route: "/api/cron/test" }));
  });
});

describe("K-060: health and alert delivery", () => {
  it("the readiness probe returns 503 when the database is down", async () => {
    profilesError = { message: "connection refused" };
    const { GET } = await import("@/app/api/health/route");
    const res = await GET(new NextRequest("http://localhost/api/health?probe=ready"));
    expect(res.status).toBe(503);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ status: "down", database: "down" });
    expect(JSON.stringify(body)).not.toContain("connection refused");
  });

  it("liveness stays 200 (deploys, CI) but reports the database state", async () => {
    profilesError = { message: "connection refused" };
    const { GET } = await import("@/app/api/health/route");
    const res = await GET(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "ok", database: "down" });
  });

  it("the public probe returns 200 when the database answers", async () => {
    const { GET } = await import("@/app/api/health/route");
    const res = await GET(new NextRequest("http://localhost/api/health"));
    expect(res.status).toBe(200);
  });

  it("warn and critical alerts are posted to the webhook once", async () => {
    vi.stubEnv("ALERT_WEBHOOK_URL", "https://hooks.example.test/T000");
    const sent: string[] = [];
    vi.stubGlobal("fetch", async (url: string, init: { body: string }) => {
      sent.push(`${url} ${init.body}`);
      return new Response("ok", { status: 200 });
    });
    const alert = { alertType: "cron_stale", severity: "warn" as const, message: "Cron job never ran: cleanup" };
    expect(await deliverAlert(alert)).toBe(true);
    expect(await deliverAlert(alert)).toBe(false); // deduped
    expect(await deliverAlert({ ...alert, severity: "info" })).toBe(false);
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Cron job never ran: cleanup");
  });

  it("no webhook configured means no delivery", async () => {
    expect(await deliverAlert({ alertType: "x", severity: "critical", message: "m" })).toBe(false);
  });
});

describe("K-034: our own backup-verification route is not treated as a probe", () => {
  it("matches probe paths on segment boundaries", () => {
    expect(isSuspiciousPath("/api/cron/backup-verification")).toBe(false);
    expect(isSuspiciousPath("/backup")).toBe(true);
    expect(isSuspiciousPath("/backup/db.sql")).toBe(true);
    expect(isSuspiciousPath("/static/.env.local")).toBe(true);
    expect(isSuspiciousPath("/wp-admin/setup.php")).toBe(true);
    expect(isSuspiciousPath("/.git/config")).toBe(true);
  });
});
