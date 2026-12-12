const DRAFT_PREFIX = "kaify-chat-draft:";
const ALEX_DRAFT_KEY = "kaify-alex-draft";

/** Leave text in a coach's composer for the next time their chat opens. */
export function setChatDraft(coachId: string, text: string): void {
  if (typeof sessionStorage === "undefined") return;
  const trimmed = text.trim();
  if (!trimmed) return;
  sessionStorage.setItem(coachId === "alex" ? ALEX_DRAFT_KEY : `${DRAFT_PREFIX}${coachId}`, trimmed);
}

export function consumeChatDraft(coachId: string): string | null {
  if (typeof sessionStorage === "undefined") return null;
  const key = coachId === "alex" ? ALEX_DRAFT_KEY : `${DRAFT_PREFIX}${coachId}`;
  const value = sessionStorage.getItem(key);
  sessionStorage.removeItem(key);
  const trimmed = value?.trim() ?? "";
  return trimmed.length > 0 ? trimmed : null;
}

export function setAlexDraft(text: string): void {
  setChatDraft("alex", text);
}

export function consumeAlexDraft(): string | null {
  return consumeChatDraft("alex");
}
