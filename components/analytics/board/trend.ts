/**
 * Several trend strings carry a hard-coded "▲" (or "▼") whatever the
 * direction. The board draws its own sign, so the arrow is dropped.
 */
export function stripTrendArrow(text: string): string {
  return text.replace(/^\s*[▲▼]\s*/u, "");
}
