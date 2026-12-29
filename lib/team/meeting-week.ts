/** Sunday UTC week key for team meeting rate limiting / uniqueness. */
export function teamMeetingWeekKey(now = new Date()): string {
  const d = new Date(now);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
}

/** When the following meeting can be opened. */
export function nextTeamMeetingDate(now = new Date()): Date {
  const next = new Date(`${teamMeetingWeekKey(now)}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 7);
  return next;
}
