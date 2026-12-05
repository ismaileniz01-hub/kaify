/**
 * K-106: most feature flags were never read, so setting them did nothing.
 * Every flag left must have a reader outside lib/feature-flags.ts.
 */
import { execSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { featureFlags } from "@/lib/feature-flags";

describe("feature flags are read (K-106)", () => {
  it.each(Object.keys(featureFlags))("%s has a reader", (flag) => {
    const readers = execSync(`git grep -l "featureFlags\.${flag}()" -- lib app components middleware.ts`, {
      encoding: "utf8",
    })
      .split("\n")
      .filter((file) => file && file !== "lib/feature-flags.ts");
    expect(readers.length).toBeGreaterThan(0);
  });
});
