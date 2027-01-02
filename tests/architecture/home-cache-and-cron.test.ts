import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  NOTIFICATIONS_EXPECTED_CADENCE,
  STREAK_RISK_HOURS,
  WATER_HOURS,
} from "@/app/api/cron/notifications/constants";

describe("home screen data", () => {
  const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");

  it("the home route reads fresh and translates after the read", () => {
    const homeRoute = read("app/api/home/route.ts");
    expect(homeRoute).toContain("localizeHomeData(await getHomeCoreData(user.id), locale)");
    expect(homeRoute).not.toContain("@/lib/cache");
  });

  it("the session start keeps to the fast home data", () => {
    const session = read("lib/services/session.service.ts");
    expect(session).toContain("getFastHomeData");
    expect(session).not.toContain("getHomeCoreData");
    expect(session).not.toContain("getGemBalance");
  });
});

describe("notification cadence coupling (REL-002)", () => {
  it("expects hourly execution for local-hour windows", () => {
    expect(NOTIFICATIONS_EXPECTED_CADENCE).toBe("hourly");
    expect(STREAK_RISK_HOURS.size).toBeGreaterThan(1);
    expect(WATER_HOURS.size).toBeGreaterThan(1);
  });

  it("keeps Vercel notifications cron as daily Hobby backup", () => {
    const vercel = JSON.parse(
      readFileSync(join(process.cwd(), "vercel.json"), "utf8"),
    ) as { crons: { path: string; schedule: string }[] };
    const entry = vercel.crons.find((c) =>
      c.path.includes("/api/cron/notifications"),
    );
    expect(entry?.schedule).toBe("0 6 * * *");
  });

  it("schedules production hourly cadence via pg_cron", () => {
    const sql = readFileSync(
      join(
        process.cwd(),
        "supabase/migrations/20260804171000_faz1_pg_cron_vault_schedules.sql",
      ),
      "utf8",
    );
    expect(sql).toContain("kaify-notifications-hourly");
    expect(sql).toMatch(/'kaify-notifications-hourly'[\s\S]*?'0 \* \* \* \*'/);
  });
});
