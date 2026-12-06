import { Manrope } from "next/font/google";

/**
 * Marketing type system.
 *
 * - Google Sans Flex (variable, with the ROND roundness axis) sets every
 *   headline and paragraph. It is OFL-licensed and bundled from
 *   `@fontsource-variable/google-sans-flex/rond.css` in the marketing layout,
 *   so it is served from our own origin (CSP `font-src 'self'`). Only the
 *   unicode ranges a page uses are downloaded (latin ≈ 71 KB, latin-ext ≈ 37 KB).
 * - Manrope covers Cyrillic and Greek, which Google Sans Flex does not ship;
 *   the browser falls back to it per glyph. It is not preloaded, so Latin
 *   pages never fetch it.
 */
export const textFont = Manrope({
  subsets: ["latin", "cyrillic", "greek"],
  weight: "variable",
  display: "swap",
  preload: false,
  variable: "--font-text",
});

export const marketingFontClass = textFont.variable;
