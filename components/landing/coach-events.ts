/**
 * Tiny window-event bridge between landing islands that do not share a React
 * tree: the hero's coach chips ask the coach stories to open a coach, and the
 * coach section tells the motion layer which coach is on screen.
 */
const REQUEST = "kaify:coach-request";
const ACTIVE = "kaify:coach-active";

export function requestCoach(index: number) {
  window.dispatchEvent(new CustomEvent<number>(REQUEST, { detail: index }));
}

export function onCoachRequest(fn: (index: number) => void): () => void {
  const handler = (event: Event) => fn((event as CustomEvent<number>).detail);
  window.addEventListener(REQUEST, handler);
  return () => window.removeEventListener(REQUEST, handler);
}

export function announceCoach(index: number, color: string) {
  window.dispatchEvent(new CustomEvent(ACTIVE, { detail: { index, color } }));
}

export function onCoachActive(fn: (detail: { index: number; color: string }) => void): () => void {
  const handler = (event: Event) => fn((event as CustomEvent<{ index: number; color: string }>).detail);
  window.addEventListener(ACTIVE, handler);
  return () => window.removeEventListener(ACTIVE, handler);
}
