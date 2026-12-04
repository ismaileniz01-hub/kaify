/**
 * K-041: backup verification only counted rows and never compared runs, so a
 * mass delete or a bad restore passed as "ok".
 */
import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/logger", () => ({
  logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn(), debug: vi.fn() },
}));

const counts: Record<string, number> = {
  profiles: 1000,
  user_streaks: 900,
  gem_ledger: 5000,
  chat_messages: 20000,
  analytics_daily: 8000,
  workout_plans: 300,
  workout_sessions: 2500,
};
let previous: Record<string, number> | null = null;

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: (table: string) => {
      if (table === "backup_verification_runs") {
        const chain = {
          select: () => chain,
          order: () => chain,
          limit: () => chain,
          maybeSingle: async () => ({
            data: previous ? { manifest: { tables: previous } } : null,
            error: null,
          }),
        };
        return chain;
      }
      return {
        select: async () => ({ count: counts[table] ?? 0, error: null }),
      };
    },
    storage: { from: () => ({ list: async () => ({ data: [], error: null }) }) },
  }),
}));

import { runBackupVerification } from "@/lib/services/backup-verification.service";

describe("K-041: backup verification compares with the previous run", () => {
  it("a stable database passes", async () => {
    previous = { ...counts, profiles: 990 };
    const result = await runBackupVerification();
    expect(result.status).toBe("ok");
  });

  it("losing most of a table fails the run", async () => {
    previous = { ...counts, profiles: 5000 };
    const result = await runBackupVerification();
    expect(result.status).toBe("error");
    expect(result.errors).toContain("row_drop:profiles:5000->1000");
  });

  it("a table that drops to zero fails the run", async () => {
    previous = { ...counts };
    counts.gem_ledger = 0;
    const result = await runBackupVerification();
    counts.gem_ledger = 5000;
    expect(result.status).toBe("error");
  });

  it("the first run has nothing to compare with", async () => {
    previous = null;
    expect((await runBackupVerification()).status).toBe("ok");
  });
});
