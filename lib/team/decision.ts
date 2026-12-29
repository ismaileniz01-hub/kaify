/**
 * What the four coaches agree on at the end of a team meeting. It is stored as
 * the (encrypted) text of a message of its own: the first line is the decision,
 * each line after it one priority.
 */
export type TeamDecision = { summary: string; priorities: string[] };

/** payload.intent of the message that holds it. */
export const TEAM_DECISION_INTENT = "council_decision";

const MAX_TEAM_PRIORITIES = 3;
const BULLET = "• ";

function oneLine(value: unknown): string {
  return typeof value === "string" ? value.replace(/^[\s•*\-–]+/, "").replace(/\s+/g, " ").trim() : "";
}

/** Reads the decision the model returned; it may also be a plain sentence. */
export function readTeamDecision(value: unknown): TeamDecision | null {
  if (typeof value === "string") {
    const summary = oneLine(value);
    return summary ? { summary, priorities: [] } : null;
  }
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const raw = value as Record<string, unknown>;
  const list = Array.isArray(raw.priorities) ? raw.priorities : [];
  const priorities = list
    .map((item) => oneLine(typeof item === "object" && item ? (item as Record<string, unknown>).text : item))
    .filter(Boolean)
    .slice(0, MAX_TEAM_PRIORITIES);
  const summary = oneLine(raw.summary) || priorities.shift() || "";
  return summary ? { summary, priorities } : null;
}

export function teamDecisionText(decision: TeamDecision): string {
  return [decision.summary, ...decision.priorities.map((line) => BULLET + line)].join("\n");
}

export function parseTeamDecisionText(text: string): TeamDecision {
  const [summary = "", ...lines] = text.split("\n");
  return { summary, priorities: lines.map(oneLine).filter(Boolean) };
}
