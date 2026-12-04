import { logger } from "@/lib/logger";

/**
 * K-060: alerts (stale crons, spend spikes, degraded mode, outbox backlog)
 * were only written to a table that nobody watches. When ALERT_WEBHOOK_URL is
 * set, warn and critical alerts are also posted there. The body carries both
 * `text` (Slack) and `content` (Discord); any JSON webhook can read either.
 * Delivery never throws and the same alert is not repeated within 10 minutes
 * per instance.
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

export async function deliverAlert(alert: {
  alertType: string;
  severity: AlertSeverity;
  message: string;
}): Promise<boolean> {
  if (alert.severity === "info") return false;
  const url = webhookUrl();
  if (!url) return false;

  const key = `${alert.alertType}:${alert.message}`;
  const now = Date.now();
  const previous = lastSent.get(key);
  if (previous !== undefined && now - previous < DEDUPE_MS) return false;
  lastSent.set(key, now);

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
      return false;
    }
    return true;
  } catch (error) {
    logger.warn("[alert] webhook failed", {
      alertType: alert.alertType,
      error: error instanceof Error ? error.message : "unknown",
    });
    return false;
  }
}

/** Test hook. */
export function __resetAlertDedupe(): void {
  lastSent.clear();
}
