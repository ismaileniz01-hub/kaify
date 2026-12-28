/**
 * Turns on the local design preview before any provider fetches. NODE_ENV is a
 * constant in every build, so a production build drops the require and with it
 * the sample data. The flag alone would not do that: Next only inlines
 * NEXT_PUBLIC_ variables that are set.
 */
if (
  process.env.NODE_ENV !== "production" &&
  process.env.NEXT_PUBLIC_DESIGN_PREVIEW === "1" &&
  typeof window !== "undefined"
) {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("./install") as typeof import("./install")).installDesignPreview();
}

export {};
