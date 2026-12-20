import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { compareDrift } from "../../scripts/ops/check-schema-drift.mjs";

/**
 * The daily drift job failed every day from 2026-11-27 because production's
 * known legacy shape always differs from the migrations. It now fails only on
 * a difference that is not in supabase/drift-baseline.sql.
 */
const script = join(process.cwd(), "scripts/ops/check-schema-drift.mjs");
const baselinePath = join(process.cwd(), "supabase/drift-baseline.sql");
const dir = mkdtempSync(join(tmpdir(), "drift-"));
const run = (diff: string) => {
  const file = join(dir, `${Math.random().toString(36).slice(2)}.sql`);
  writeFileSync(file, diff);
  const r = spawnSync(process.execPath, [script, file, baselinePath], { encoding: "utf8" });
  return { code: r.status, out: `${r.stdout}${r.stderr}` };
};

describe("check-schema-drift", { timeout: 30_000 }, () => {
  const baseline = readFileSync(baselinePath, "utf8");

  it("passes on the known production drift", () => {
    expect(run(baseline).code).toBe(0);
  });

  it("passes when production differs less than before", () => {
    const r = run("");
    expect(r.code).toBe(0);
    expect(r.out).toContain("can be trimmed");
  });

  it("fails on a new difference and names it", () => {
    const r = run(`${baseline}\nalter table "public"."profiles" add column "nickname" text;\n`);
    expect(r.code).toBe(1);
    expect(r.out).toContain('add column "nickname" text');
  });

  it("ignores indentation, blank lines and comments", () => {
    const res = compareDrift("  grant select on t to anon;\n\n-- note\n", "grant select on t to anon;");
    expect(res).toEqual({ added: [], resolved: [] });
  });

  it("fails closed without a baseline", () => {
    const r = spawnSync(process.execPath, [script, "/dev/null", join(dir, "missing.sql")], { encoding: "utf8" });
    expect(r.status).toBe(2);
  });

  it("the baseline holds SQL only, no CI log markers", () => {
    expect(baseline).not.toMatch(/##\[|\u001b\[|^\d{4}-\d{2}-\d{2}T/m);
  });
});
