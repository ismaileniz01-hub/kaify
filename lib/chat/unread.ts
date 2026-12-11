const SEEN_KEY = "kaify-chat-seen";

/** When this device last saw each coach's thread (ISO time). */
export function readSeen(coachId: string): string | null {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string>;
    return typeof all[coachId] === "string" ? all[coachId] : null;
  } catch {
    return null;
  }
}

export function writeSeen(coachId: string, iso: string): void {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "{}") as Record<string, string>;
    all[coachId] = iso;
    localStorage.setItem(SEEN_KEY, JSON.stringify(all));
  } catch {
    // Storage blocked: the divider simply does not show next time.
  }
}

/**
 * The first coach message newer than the last visit, when the thread has
 * something older above it; that is where "New messages" goes.
 */
export function firstUnreadId(
  messages: readonly { id: string; from: string; at?: string }[],
  seenIso: string | null,
): string | null {
  if (!seenIso) return null;
  const seen = Date.parse(seenIso);
  if (!Number.isFinite(seen)) return null;
  const index = messages.findIndex(
    (m) => m.from === "coach" && m.at != null && Date.parse(m.at) > seen,
  );
  return index > 0 ? messages[index].id : null;
}

export function latestAt(messages: readonly { at?: string }[]): string | null {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i].at) return messages[i].at ?? null;
  }
  return null;
}
