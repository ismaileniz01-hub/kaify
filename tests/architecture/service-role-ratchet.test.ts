/**
 * K-055: 41 of 49 services use the service-role client, which skips RLS, so
 * a missing user_id filter would leak across users with nothing behind it.
 * Moving reads to the RLS client needs the production policies verified
 * first (they drifted, K-139), so for now this ratchet stops the number from
 * growing. When a service moves to createServerSupabaseClient, lower the
 * ceilings.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const MAX_FILES = 41;
const MAX_CALLS = 99;

describe("service-role use in lib/services does not grow (K-055)", () => {
  const dir = join(process.cwd(), "lib", "services");
  const files = readdirSync(dir).filter((name) => name.endsWith(".ts"));
  const usage = files
    .map((name) => ({
      name,
      calls: (readFileSync(join(dir, name), "utf8").match(/createAdminSupabaseClient\(\)/g) ?? []).length,
    }))
    .filter((entry) => entry.calls > 0);

  it(`at most ${MAX_FILES} service files use the service-role client`, () => {
    expect(usage.length, usage.map((u) => u.name).join(", ")).toBeLessThanOrEqual(MAX_FILES);
  });

  it(`at most ${MAX_CALLS} service-role client calls in services`, () => {
    expect(usage.reduce((sum, u) => sum + u.calls, 0)).toBeLessThanOrEqual(MAX_CALLS);
  });
});
