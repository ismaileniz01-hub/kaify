/**
 * Alerts (stale crons, spend spikes, degraded mode) reach the owner through
 * Sentry, which Kaify already uses; ALERT_WEBHOOK_URL stays optional.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const sentry = vi.hoisted(() => ({
  messages: [] as { message: string; level?: string; tags: Record<string, string>; fingerprint?: string[] }[],
}));

vi.mock("@/lib/sentry/options", () => ({ isSentryEnabled: () => true }));
vi.mock("@sentry/nextjs", () => ({
  withScope: (fn: (scope: unknown) => void) => {
    const current: { level?: string; tags: Record<string, string>; fingerprint?: string[] } = { tags: {} };
    const scope = {
      setLevel: (level: string) => (current.level = level),
      setTag: (key: string, value: string) => (current.tags[key] = value),
      setFingerprint: (fp: string[]) => (current.fingerprint = fp),
    };
    (globalThis as { __scope?: typeof current }).__scope = current;
    fn(scope);
  },
  captureMessage: (message: string) => {
    const scope = (globalThis as { __scope?: { level?: string; tags: Record<string, string>; fingerprint?: string[] } }).__scope;
    sentry.messages.push({ message, level: scope?.level, tags: { ...(scope?.tags ?? {}) }, fingerprint: scope?.fingerprint });
  },
}));

import { __resetAlertDedupe, deliverAlert } from "@/lib/observability/alert-webhook";

describe("alerts go to Sentry", () => {
  beforeEach(() => {
    sentry.messages.length = 0;
    __resetAlertDedupe();
    vi.unstubAllEnvs();
    vi.stubEnv("ALERT_WEBHOOK_URL", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("a critical alert becomes one fatal Sentry issue per alert type, without a webhook", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    expect(await deliverAlert({ alertType: "degraded_mode", severity: "critical", message: "db down" })).toBe(true);
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(sentry.messages).toEqual([
      {
        message: "[alert] degraded_mode: db down",
        level: "fatal",
        tags: { alert_type: "degraded_mode", alert_severity: "critical" },
        fingerprint: ["kaify-alert", "degraded_mode"],
      },
    ]);
  });

  it("warn maps to warning; repeats are deduped and info is not sent", async () => {
    const alert = { alertType: "cron_stale", severity: "warn" as const, message: "cleanup never ran" };
    expect(await deliverAlert(alert)).toBe(true);
    expect(await deliverAlert(alert)).toBe(false);
    expect(await deliverAlert({ ...alert, alertType: "x", severity: "info" })).toBe(false);
    expect(sentry.messages.map((m) => m.level)).toEqual(["warning"]);
  });

  it("with a webhook too, both channels get the alert and a failing webhook still counts Sentry", async () => {
    vi.stubEnv("ALERT_WEBHOOK_URL", "https://hooks.example.test/T000");
    vi.stubGlobal("fetch", async () => new Response("no", { status: 500 }));
    expect(await deliverAlert({ alertType: "spend_spike", severity: "warn", message: "3x" })).toBe(true);
    expect(sentry.messages).toHaveLength(1);
  });
});
