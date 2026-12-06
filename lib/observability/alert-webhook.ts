import * as Sentry from "@sentry/nextjs";
import { logger } from "@/lib/logger";
import { isSentryEnabled } from "@/lib/sentry/options";

/**
 * K-060: alerts (stale crons, spend spikes, degraded mode, outbox backlog)
 * were only written to a table that nobody watches. When ALERT_WEBHOOK_URL is
 * set, warn and critical alerts are also posted there. The body carries both
 * `text` (Slack) and `content` (Discord); any JSON webhook can read either.
 * Delivery never throws and the same alert is not repeated within 10 minutes
 * per instance.
 *
 * Warn and critical alerts also go to Sentry as a message event, one issue per
 * alert type (fingerprint), so Sentry's issue alert rules notify the owner
 * without a separate webhook.
 */

export type AlertSeverity = "info" | "warn" | "critical";

const DEDUPE_MS = 10 * 60 * 1000;
const lastSent = new Map<string, number>();

function webhookUrl(): string | null {
  const raw = process.env.ALERT_WEBHOOK_URL?.trim();
  if (!raw || raw.includes("your_")) return null;
  try {
    const url = new URL(raw);
    return url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

function sendToSentry(alert: { alertType: string; severity: AlertSeverity; message: string }): boolean {
  if (!isSentryEnabled()) return false;
  try {
    Sentry.withScope((scope) => {
      scope.setLevel(alert.severity === "critical" ? "fatal" : "warning");
      scope.setTag("alert_type", alert.alertType);
      scope.setTag("alert_severity", alert.severity);
      scope.setFingerprint(["kaify-alert", alert.alertType]);
      Sentry.captureMessage(`[alert] ${alert.alertType}: ${alert.message}`.slice(0, 500));
    });
    return true;
  } catch {
    // Never let observability failures affect the caller.
    return false;
  }
}

export async function deliverAlert(alert: {
  alertType: string;
  severity: AlertSeverity;
  message: string;
}): Promise<boolean> {
  if (alert.severity === "info") return false;
  const url = webhookUrl();
  if (!url && !isSentryEnabled()) return false;

  const key = `${alert.alertType}:${alert.message}`;
  const now = Date.now();
  const previous = lastSent.get(key);
  if (previous !== undefined && now - previous < DEDUPE_MS) return false;
  lastSent.set(key, now);

  const sentToSentry = sendToSentry(alert);
  if (!url) return sentToSentry;

  const env = process.env.RAILWAY_ENVIRONMENT_NAME ?? process.env.NODE_ENV ?? "unknown";
  const text = `[Kaify ${env}] ${alert.severity.toUpperCase()} ${alert.alertType}: ${alert.message}`.slice(
    0,
    1800,
  );
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, content: text }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) {
      logger.warn("[alert] webhook rejected", { status: res.status, alertType: alert.alertType });
      return sentToSentry;
    }
    return true;
  } catch (error) {
    logger.warn("[alert] webhook failed", {
      alertType: alert.alertType,
      error: error instanceof Error ? error.message : "unknown",
    });
    return sentToSentry;
  }
}

/** Test hook. */
export function __resetAlertDedupe(): void {
  lastSent.clear();
}
