/**
 * Real screenshots of the Kaify app shown on the website. Only screenshots
 * taken from the real app belong here: never mock-ups, stock or generated
 * images presented as the app. The member in them is an example.
 *
 * Portrait, 780 × 1688 px, .webp, in public/marketing/app/. English in every
 * language (owner, 2026-12-29).
 */
export type AppScreenId = "home" | "maya" | "leo" | "alex" | "week" | "team";

export const APP_SCREEN_SIZE = { width: 780, height: 1688 } as const;

export function appScreenSrc(id: AppScreenId): string {
  return `/marketing/app/${id}.webp`;
}
