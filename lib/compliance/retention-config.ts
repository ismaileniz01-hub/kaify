/** Retention periods for automated purge (Compliance Faz 3). */

export const RETENTION = {
  chatMonths: 24,
  coachingMemoryMonths: 24,
  analyticsMonths: 36,
  healthStepsMonths: 36,
  /** K-068: workout sessions/set logs and finished plans (health metrics). */
  workoutHistoryMonths: 36,
  /** K-068: meal-scan corrections carry calories/macros (health metrics). */
  scanCorrectionsMonths: 36,
  aiUsageLedgerMonths: 24,
  notificationsMonths: 12,
  dataExportLogsMonths: 24,
  /**
   * Pending legal/privacy approval. Automated deletion stays disabled until
   * KVKK/GDPR counsel approves and versions a concrete period.
   */
  adminAuditDays: null,
  /**
   * billing_events row retention. Matches docs/compliance/retention-policy.md
   * (7 years / tax-accounting). OWNER_REVIEW if legal counsel revises.
   */
  billingEventsMonths: 84,
  usageEventsMonths: 24,
  referralEventsMonths: 36,
  domainEventsDays: 90,
} as const;

export const RETENTION_WARNING_DAYS = 30;

export function monthsAgoIso(months: number): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString();
}

export function daysAgoIso(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString();
}

export function monthsAgoDate(months: number): string {
  const d = new Date();
  d.setUTCMonth(d.getUTCMonth() - months);
  return d.toISOString().slice(0, 10);
}

export function addDaysIso(iso: string, days: number): string {
  const d = new Date(iso);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString();
}
