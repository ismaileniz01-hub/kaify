/** "/l/tr/pricing" → "/pricing": someone opened the internal address (marketing-rewrites.mjs). */
export function publicPathOfMarketingLang(pathname: string): string | null {
  const match = /^\/l\/[A-Za-z-]+(\/.*)?$/.exec(pathname);
  return match ? (match[1] ?? "/") : null;
}
