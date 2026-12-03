/**
 * K-094: admin routes that read or change user data write to admin_audit_log,
 * and a failed hub unlock is recorded too. New admin routes must either audit
 * or be added here with a reason.
 */
import { readdirSync, readFileSync, statSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

const ADMIN_API = join(process.cwd(), "app/api/admin");

/** Routes that expose no per-user data (reason required). */
const NO_AUDIT_NEEDED: Record<string, string> = {
  "audit/route.ts": "reads the audit log itself",
  "overview/route.ts": "aggregate counts only",
  "hub/lock/route.ts": "ends the admin's own hub session",
  "hub/status/route.ts": "reports the admin's own hub session",
};

function routeFiles(dir: string, prefix = ""): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = join(dir, name);
    const rel = prefix ? `${prefix}/${name}` : name;
    if (statSync(full).isDirectory()) return routeFiles(full, rel);
    return name === "route.ts" ? [rel] : [];
  });
}

describe("admin audit coverage (K-094)", () => {
  it("every admin route audits or is listed with a reason", () => {
    const missing = routeFiles(ADMIN_API).filter((rel) => {
      if (rel in NO_AUDIT_NEEDED) return false;
      return !readFileSync(join(ADMIN_API, rel), "utf8").includes("recordAdminAction(");
    });
    expect(missing).toEqual([]);
  });

  it("records failed hub unlocks before refusing", () => {
    const verify = readFileSync(join(ADMIN_API, "hub/verify/route.ts"), "utf8");
    expect(verify).toMatch(/admin_hub\.unlock_failed[\s\S]{0,200}throw new ApiError\("FORBIDDEN"/);
  });

  it("audits support inbox reads", () => {
    const support = readFileSync(join(ADMIN_API, "support/route.ts"), "utf8");
    expect(support).toContain("support.ticket_read");
    expect(support).toContain("support.list_read");
  });
});
