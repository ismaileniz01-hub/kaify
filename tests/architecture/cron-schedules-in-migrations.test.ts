/**
 * K-034: every cron route must be scheduled by the migration chain, not only
 * by an ops script or vercel.json (Railway ignores vercel.json), and every
 * scheduled job must be one the dead-man monitor expects (K-059).
 */
import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { EXPECTED_CRON_JOBS } from "@/lib/services/cron-monitor.service";

const root = process.cwd();
const cronRoutes = readdirSync(join(root, "app/api/cron"), { withFileTypes: true })
  .filter((d) => d.isDirectory() && existsSync(join(root, "app/api/cron", d.name, "route.ts")))
  .map((d) => d.name);
const migrations = readdirSync(join(root, "supabase/migrations"))
  .filter((f) => f.endsWith(".sql"))
  .map((f) => readFileSync(join(root, "supabase/migrations", f), "utf8"))
  .join("\n");

describe("K-034: cron routes are scheduled by migrations", () => {
  it.each(cronRoutes)("%s has a pg_cron schedule in supabase/migrations", (name) => {
    expect(migrations).toContain(`/api/cron/${name}'`);
  });

  it("every cron route is watched by the dead-man monitor", () => {
    expect(Object.keys(EXPECTED_CRON_JOBS).sort()).toEqual([...cronRoutes].sort());
  });
});
