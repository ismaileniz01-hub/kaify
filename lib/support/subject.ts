/**
 * What a support conversation is about. The ticket's subject keeps it as
 * "payment · iPhone · Kaify · 1.0.4", readable as it is and parsed back here.
 */
export const SUPPORT_TOPICS = ["app", "coach", "payment", "account", "other"] as const;

export type SupportTopic = (typeof SUPPORT_TOPICS)[number];

const SEPARATOR = " · ";

export function isSupportTopic(value: unknown): value is SupportTopic {
  return typeof value === "string" && (SUPPORT_TOPICS as readonly string[]).includes(value);
}

export function supportSubject(topic: SupportTopic, client?: string | null): string {
  const detail = client?.replace(/\s+/g, " ").trim().slice(0, 80);
  return detail ? `${topic}${SEPARATOR}${detail}` : topic;
}

export function parseSupportSubject(subject: string): { topic: SupportTopic; client: string | null } {
  const [first = "", ...rest] = subject.split(SEPARATOR);
  if (!isSupportTopic(first)) return { topic: "other", client: null };
  return { topic: first, client: rest.join(SEPARATOR) || null };
}
