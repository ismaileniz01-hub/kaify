export type QueuedChat = {
  coachId: string;
  text: string;
  queuedAt: number;
};

const QUEUE_KEY = "kaify-chat-offline-queue";

function readQueue(): QueuedChat[] {
  if (typeof sessionStorage === "undefined") return [];
  try {
    const raw = sessionStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as QueuedChat[];
    return Array.isArray(parsed) ? parsed.filter((item) => item?.text) : [];
  } catch {
    return [];
  }
}

function writeQueue(items: QueuedChat[]): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    sessionStorage.setItem(QUEUE_KEY, JSON.stringify(items.slice(0, 20)));
  } catch {
    // quota / private mode
  }
}

export function enqueueOfflineChat(coachId: string, text: string): void {
  const trimmed = text.trim();
  if (!trimmed) return;
  writeQueue([
    ...readQueue(),
    { coachId, text: trimmed, queuedAt: Date.now() },
  ]);
}

export function peekOfflineChats(coachId: string): QueuedChat[] {
  return readQueue().filter((item) => item.coachId === coachId);
}

/**
 * K-074: remove one message only after the server accepted it. Dequeuing the
 * whole queue before sending lost every message after the first.
 */
export function removeOfflineChat(item: QueuedChat): void {
  const all = readQueue();
  const index = all.findIndex(
    (q) => q.coachId === item.coachId && q.queuedAt === item.queuedAt && q.text === item.text,
  );
  if (index < 0) return;
  writeQueue([...all.slice(0, index), ...all.slice(index + 1)]);
}

/**
 * Sends this coach's queued messages in order. Each one leaves the queue only
 * after `send` reports the server accepted it; the first failure stops the
 * flush and keeps it and everything after it for the next attempt.
 */
export async function flushOfflineChats(
  coachId: string,
  send: (text: string) => Promise<boolean>,
): Promise<number> {
  let sent = 0;
  for (const item of peekOfflineChats(coachId)) {
    if (!(await send(item.text))) break;
    removeOfflineChat(item);
    sent += 1;
  }
  return sent;
}

export function offlineQueueCount(coachId?: string): number {
  const all = readQueue();
  return coachId ? all.filter((item) => item.coachId === coachId).length : all.length;
}
