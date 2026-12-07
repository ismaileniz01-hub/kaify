/**
 * Turns on the local design preview before any provider fetches. The flag is
 * inlined at build time: without NEXT_PUBLIC_DESIGN_PREVIEW=1 the condition is
 * a constant false and the bundler drops the require (and the sample data).
 */
if (process.env.NEXT_PUBLIC_DESIGN_PREVIEW === "1" && typeof window !== "undefined") {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  (require("./install") as typeof import("./install")).installDesignPreview();
}

export {};
