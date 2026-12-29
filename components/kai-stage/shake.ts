/** Shakes the stage card. Its code boxes stay red until `calmCard`. */
export function shakeCard(inside: Element | null): void {
  const card = inside?.closest<HTMLElement>(".card");
  if (!card) return;
  card.classList.remove("shake");
  void card.offsetWidth;
  card.classList.add("shake");
}

export function calmCard(inside: Element | null): void {
  inside?.closest(".card")?.classList.remove("shake");
}
