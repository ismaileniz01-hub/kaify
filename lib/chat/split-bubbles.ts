const LEAD_MAX_CHARS = 140;

/**
 * A coach reply that opens with a short line and a blank line is shown as two
 * messages: the reaction, then the rest. Decided from the opening alone, so
 * it never changes its mind while the reply is still streaming in.
 */
export function splitCoachBubbles(text: string): { lead: string; rest: string } | null {
  const match = /^\s*(\S[^\n]*)\n[ \t]*\n\s*(?=\S)/u.exec(text);
  if (!match) return null;
  const lead = match[1]!.trim();
  if (lead.length > LEAD_MAX_CHARS || /[:：]$/u.test(lead) || /^(?:[-*•#>|]|\d+[.)])/u.test(lead)) return null;
  return { lead, rest: text.slice(match[0].length) };
}

/** How long the coach "types" the second message: longer text, longer pause. */
export function secondBubbleDelayMs(rest: string): number {
  return Math.min(1500, 650 + rest.length * 6);
}
