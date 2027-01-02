/**
 * Chrome does not know a few of our languages at all. Those bring their country
 * names along with their texts (lib/i18n/countries). Kept apart from
 * lib/country-names.ts so that the language loader stays small.
 */
const brought = new Map<string, Record<string, string>>();

export function registerCountryNames(lang: string, names: Record<string, string>): void {
  brought.set(lang, names);
}

export function ownCountryName(lang: string, code: string): string | undefined {
  return brought.get(lang)?.[code];
}
