/**
 * Real screenshots of the Kaify app shown on the website. Only screenshots
 * taken from the real app belong here: never mock-ups, stock or generated
 * images presented as the app.
 *
 * To add one, save a portrait screenshot (600 × 1067 px, .webp) under
 * public/marketing/ with the file name below and add it to APP_SCREENS.
 * Wanted next, in this order:
 *   app-chat.webp        a coach chat (Alex, Maya, Leo or Kai)
 *   app-meal-scan.webp   Maya's meal photo scan result
 *   app-leaderboard.webp the country leaderboard with members on it
 *   app-streak.webp      the streak screen with Kai
 *   app-physique.webp    Leo's physique scan
 *   app-market.webp      the market with Freezies and auras
 * The homepage shows the first three in the features board, and the
 * leaderboard section shows "leaderboard" while the live board is empty.
 */

export type AppScreenId = "home" | "chat" | "meal-scan" | "leaderboard" | "streak" | "physique" | "market";

export type AppScreen = {
  id: AppScreenId;
  src: string;
  width: number;
  height: number;
  /** Translation key for the screenshot's alt text. */
  altKey: string;
};

export const APP_SCREENS: readonly AppScreen[] = [
  { id: "home", src: "/marketing/app-home.webp", width: 600, height: 1067, altKey: "landing.screens.home_alt" },
];

export function appScreen(id: AppScreenId): AppScreen | undefined {
  return APP_SCREENS.find((screen) => screen.id === id);
}

/** Screens for the homepage features board: home first, then up to two more. */
export function boardScreens(): AppScreen[] {
  const home = appScreen("home");
  const rest = APP_SCREENS.filter((screen) => screen.id !== "home" && screen.id !== "leaderboard");
  return [...(home ? [home] : []), ...rest].slice(0, 3);
}
