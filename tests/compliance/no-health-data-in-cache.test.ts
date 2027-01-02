import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { describe, expect, it } from "vitest";
import { CacheKeys } from "@/lib/cache/keys";

/**
 * The cache is run by an outside company whose contract forbids special
 * category data (KVKK Art. 6, GDPR Art. 9). Weight, meals, water, steps and
 * chats were copied there until 2026-12-29. Every file that stores a value in
 * the cache is listed here with what it stores; a new one has to be looked at
 * and added by hand.
 */
const STORES: Record<string, string> = {
  "app/api/cron/notifications/route.ts": "position of the hourly job (a member id)",
  "lib/ai/daily-cost-cap.ts": "what all AI calls cost today",
  "lib/auth/native-handoff-ticket.ts": "one-time sign-in ticket for the phone app",
  "lib/resilience/circuit.ts": "whether an outside service is down",
  "lib/resilience/degraded-mode.ts": "whether the app runs in reduced mode",
  "lib/services/avatar-storage.service.ts": "short-lived address of a profile picture",
  "lib/services/coach.service.ts": "the public list of coaches",
  "lib/services/leaderboard-snapshot.service.ts": "country totals",
  "lib/services/leaderboard.service.ts": "country totals",
  "lib/services/market.service.ts": "the public shop list",
  "lib/services/retention-purge.service.ts": "position of the deletion job",
  "lib/services/safety-facts-backfill.service.ts": "position of a one-time job",
};

const ROOT = process.cwd();
function files(dir: string): string[] {
  return readdirSync(join(ROOT, dir)).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(join(ROOT, path)).isDirectory()) return files(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const storing = ["app", "lib"]
  .flatMap(files)
  .map((path) => ({ path: relative(".", path).split(sep).join("/"), text: readFileSync(join(ROOT, path), "utf8") }))
  .filter(({ path, text }) => {
    if (path === "lib/cache.ts") return false;
    const imported = [...text.matchAll(/import \{([^}]*)\} from "@\/lib\/cache"/g)].map((m) => m[1]).join(",");
    return /\b(cached|cachedWithStale|cacheSet)\b/.test(imported);
  });

describe("no health data in the outside cache", () => {
  it("only the listed files store something in the cache", () => {
    expect(storing.map((f) => f.path).sort()).toEqual(Object.keys(STORES).sort());
  });

  it("has no key for health or analytics data", () => {
    const u = "11111111-1111-1111-1111-111111111111";
    const keys = Object.values(CacheKeys).map((key) => (key as (arg: string) => string)(u));
    expect(keys.filter((key) => /health|analytics|home|meal|weight|workout|chat|memory/.test(key))).toEqual([]);
  });

  it("none of them reads weight, food, water, workouts or chat texts to store them", () => {
    const wrong = storing
      .filter(({ text }) => /getHomeCoreData|getAnalyticsBundle|getTodayNutritionSnapshot|from\("analytics_daily"\)/.test(text))
      .map((f) => f.path)
      .filter((path) => !path.startsWith("app/api/cron/") && !path.endsWith("retention-purge.service.ts"));
    expect(wrong).toEqual([]);
  });
});
