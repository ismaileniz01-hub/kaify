/**
 * K-055: most server code uses the service-role client, which skips RLS, so
 * a missing user_id filter would leak across users with nothing behind it.
 * The production read policies were verified on 2026-12-06 (own-row SELECT on
 * every user table, RLS on everywhere) and the first request-path reads moved
 * (chat and team-chat history, consent checks, the user's support ticket).
 * When more code moves to createServerSupabaseClient, lower the ceilings.
 *
 * Counts every call in app/ and lib/ (not only lib/services), and any alias
 * import, so moving a call into a helper does not hide it.
 *
 * 2026-12-12 (K-120): +1 file for gem-purchase.service.ts, which credits
 * App Store / Google Play gem packs through service-role-only RPCs; the call
 * count stays, as market.service.ts now shares one call site.
 *
 * 2026-12-20: +1 file and +1 call for coach-eval-runs.service.ts, which reads
 * and writes admin_eval_runs, a service-role-only table for the admin coach
 * eval page.
 *
 * 2026-12-20: +1 call (no new file) in analytics-write.repository.ts: today's
 * logged weight updates the owner's profiles.weight_kg (filtered by user id),
 * which also runs from chat confirmations outside a cookie session.
 *
 * 2026-12-22: +1 file and +2 calls for background step sync.
 * health-sync-token.repository.ts (one call site) reads and writes
 * health_sync_tokens, a service-role-only table of hashed device tokens, and
 * consent.service.ts checks health consent for the background upload, which
 * carries a device token instead of a session.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";

const MAX_FILES = 69;
const MAX_CALLS = 139;
const ROOT = process.cwd();

function sourceFiles(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    if (statSync(full).isDirectory()) sourceFiles(full, out);
    else if (/\.(ts|tsx)$/.test(name)) out.push(relative(ROOT, full).split(sep).join("/"));
  }
  return out;
}

const CALL = /(?<!function\s)\bcreateAdminSupabaseClient\s*\(/g;
const ALIAS = /createAdminSupabaseClient\s+as\s+\w+/;

describe("service-role use does not grow (K-055)", () => {
  const usage = ["app", "lib"]
    .flatMap((dir) => sourceFiles(join(ROOT, dir)))
    .map((file) => ({ file, source: readFileSync(join(ROOT, file), "utf8") }))
    .map(({ file, source }) => ({ file, calls: (source.match(CALL) ?? []).length, aliased: ALIAS.test(source) }))
    .filter((entry) => entry.calls > 0 || entry.aliased);

  it(`at most ${MAX_FILES} files in app/ and lib/ use the service-role client`, () => {
    expect(usage.length, usage.map((u) => u.file).join(", ")).toBeLessThanOrEqual(MAX_FILES);
  });

  it(`at most ${MAX_CALLS} service-role client calls in app/ and lib/`, () => {
    expect(usage.reduce((sum, u) => sum + u.calls, 0)).toBeLessThanOrEqual(MAX_CALLS);
  });

  it("nobody imports the service-role client under another name", () => {
    expect(usage.filter((u) => u.aliased).map((u) => u.file)).toEqual([]);
  });
});
