import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { defineCronRoute } from "@/lib/api/route-handler";
import { logger } from "@/lib/logger";
import { recordCronRun } from "@/lib/services/cron-monitor.service";
import {
  createNotificationsBatch,
  type CreateNotificationInput,
} from "@/lib/services/notifications.service";
import { cacheGet, cacheSet, cacheDelete } from "@/lib/cache";
import { createExecutionBudget } from "@/lib/cron/execution-budget";
import {
  PRAISE_HOUR,
  STREAK_RISK_HOURS,
  WATER_HOURS,
  WEEKLY_HOURS,
} from "./constants";
import { sendCoachFirstMessages } from "@/lib/services/coach-first.service";
import { isQuietHour } from "@/lib/notifications/quiet-hours";
import { selectInChunks } from "@/lib/supabase/in-chunks";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

type LocalParts = { date: string; hour: number; weekday: string };

/** Resolves a user's local date/hour/weekday from an IANA timezone. */
function localParts(tz: string, now: Date): LocalParts {
  const zone = tz && tz.length > 0 ? tz : "UTC";
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      hour12: false,
      weekday: "short",
    }).formatToParts(now);
    const get = (t: string) => parts.find((p) => p.type === t)?.value ?? "";
    let hour = parseInt(get("hour"), 10);
    if (Number.isNaN(hour) || hour === 24) hour = 0;
    return {
      date: `${get("year")}-${get("month")}-${get("day")}`,
      hour,
      weekday: get("weekday"),
    };
  } catch {
    const iso = now.toISOString();
    return { date: iso.slice(0, 10), hour: now.getUTCHours(), weekday: "" };
  }
}

/** ISO week key (e.g. 2026-W27) for weekly-summary dedup. */
function isoWeek(date: Date): string {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const day = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - day);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * GET /api/cron/notifications — timezone-aware engagement notifications.
 * Intended to run hourly. Each notification uses a dedup key so repeated runs
 * within a window never create duplicates.
 *
 * Production hourly cadence is provided by pg_cron (Hobby-safe);
 * the Vercel daily entry is a backup only. See ./constants.ts for hour windows.
 */
export const GET = defineCronRoute("/api/cron/notifications", async () => {
  try {
    const admin = createAdminSupabaseClient();
    const now = new Date();
    const week = isoWeek(now);

    // Keyset pagination over profiles: PostgREST caps a single select at ~1000
    // rows, so unbounded selects would silently skip users beyond the first
    // page. Paging by id keeps memory flat and scales to 10k+ users.
    const PAGE_SIZE = 1000;
    const budget = createExecutionBudget(45_000);
    const saved = await cacheGet<{ lastId: string }>("cron:notifications:cursor:v1");
    let lastId = saved?.lastId ?? "";
    let totalCandidates = 0;
    let totalCreated = 0;
    let complete = true;

    for (;;) {
      let query = admin
        .from("profiles")
        .select("id, timezone")
        .order("id", { ascending: true })
        .limit(PAGE_SIZE);
      if (lastId) query = query.gt("id", lastId);

      const { data: profiles, error: profilesError } = await query;
      if (profilesError) throw profilesError;
      if (!profiles || profiles.length === 0) break;

      const ids = profiles.map((p) => p.id);

      // K-045: chunked `.in()` lists (a 1000-id list overflows the URL), and a
      // failed read stops the run instead of falling back to default settings.
      const fromDate = new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const toDate = new Date(now.getTime() + 36 * 60 * 60 * 1000).toISOString().slice(0, 10);
      const sentSince = new Date(now.getTime() - 36 * 60 * 60 * 1000).toISOString();
      const [settings, streaks, waterRows, sentRows] = await Promise.all([
        selectInChunks("notifications.user_settings", ids, (chunk) =>
          admin
            .from("user_settings")
            .select(
              "user_id, water_reminder, workout_reminders, notify_weekly, notify_praise, quiet_hours_start, quiet_hours_end, daily_push_cap",
            )
            .in("user_id", chunk),
        ),
        selectInChunks("notifications.user_streaks", ids, (chunk) =>
          admin
            .from("user_streaks")
            .select("user_id, current_streak, last_check_in_date")
            .in("user_id", chunk),
        ),
        selectInChunks("notifications.analytics_daily", ids, (chunk) =>
          admin
            .from("analytics_daily")
            .select("user_id, entry_date, water_liters, water_goal_liters")
            .in("user_id", chunk)
            .gte("entry_date", fromDate)
            .lte("entry_date", toDate),
        ),
        // The daily cap counts what earlier hourly runs already sent today.
        selectInChunks("notifications.sent_today", ids, (chunk) =>
          admin
            .from("notifications")
            .select("user_id, created_at")
            .in("user_id", chunk)
            .gte("created_at", sentSince),
        ),
      ]);
      const sentByUser = new Map<string, string[]>();
      for (const row of sentRows) {
        const list = sentByUser.get(row.user_id) ?? [];
        list.push(row.created_at);
        sentByUser.set(row.user_id, list);
      }

      const settingsById = new Map(settings.map((s) => [s.user_id, s]));
      const streakById = new Map(streaks.map((s) => [s.user_id, s]));
      const waterByUserDate = new Map(
        waterRows.map((row) => [
          `${row.user_id}:${row.entry_date}`,
          row,
        ]),
      );

      const jobs: CreateNotificationInput[] = [];

      for (const profile of profiles) {
        const { date, hour, weekday } = localParts(profile.timezone ?? "UTC", now);
        const setting = settingsById.get(profile.id);
        const streak = streakById.get(profile.id);

        const workoutOn = setting?.workout_reminders ?? true;
        const waterOn = setting?.water_reminder ?? false;
        const weeklyOn = setting?.notify_weekly ?? true;
        const praiseOn = setting?.notify_praise ?? true;
        const currentStreak = streak?.current_streak ?? 0;
        const checkedInToday = streak?.last_check_in_date === date;
        const quiet = isQuietHour(
          hour,
          setting?.quiet_hours_start ?? null,
          setting?.quiet_hours_end ?? null,
        );
        const cap = setting?.daily_push_cap ?? 8;
        const tz = profile.timezone ?? "UTC";
        let sentToday = (sentByUser.get(profile.id) ?? []).filter(
          (at) => localParts(tz, new Date(at)).date === date,
        ).length;

        const canPush = () => !quiet && sentToday < cap;
        const notePush = () => {
          sentToday += 1;
        };

        // 1. Streak risk — evening, streak alive, not yet checked in today.
        if (
          canPush() &&
          workoutOn &&
          STREAK_RISK_HOURS.has(hour) &&
          currentStreak >= 1 &&
          !checkedInToday
        ) {
          jobs.push({
            userId: profile.id,
            type: "streak_risk",
            titleKey: "notif.streak_risk.title",
            bodyKey: "notif.streak_risk.body",
            params: { streak: currentStreak },
            dedupKey: `streak_risk:${date}`,
          });
          notePush();
        }

        // 2. Water reminder — a few times a day when enabled.
        if (canPush() && waterOn && WATER_HOURS.has(hour)) {
          const water = waterByUserDate.get(`${profile.id}:${date}`);
          const drank = Number(water?.water_liters) || 0;
          const goal = Number(water?.water_goal_liters) || 2.5;
          if (drank < goal) {
            jobs.push({
              userId: profile.id,
              type: "water_reminder",
              titleKey: "notif.water_reminder.title",
              bodyKey: "notif.water_reminder.body",
              dedupKey: `water:${date}:${hour}`,
            });
            notePush();
          }
        }

        // 3. Weekly summary — Sunday evening.
        if (canPush() && weeklyOn && weekday === "Sun" && WEEKLY_HOURS.has(hour)) {
          jobs.push({
            userId: profile.id,
            type: "weekly_summary",
            titleKey: "notif.weekly_summary.title",
            bodyKey: "notif.weekly_summary.body",
            params: { streak: currentStreak },
            dedupKey: `weekly:${week}`,
          });
          notePush();
        }

        // 4. Praise — midday encouragement for engaged users.
        if (
          canPush() &&
          praiseOn &&
          hour === PRAISE_HOUR &&
          currentStreak >= 3 &&
          currentStreak % 3 === 0
        ) {
          jobs.push({
            userId: profile.id,
            type: "praise",
            titleKey: "notif.praise.title",
            bodyKey: "notif.praise.body",
            params: { streak: currentStreak },
            dedupKey: `praise:${date}`,
          });
          notePush();
        }
      }

      totalCandidates += jobs.length;
      totalCreated += await createNotificationsBatch(jobs);

      lastId = ids[ids.length - 1];
      if (profiles.length < PAGE_SIZE) break;
      if (!budget.hasTimeFor(1_500)) {
        complete = false;
        await cacheSet("cron:notifications:cursor:v1", { lastId }, 60 * 60 * 6);
        logger.info("cron.notifications partial", { lastId, totalCreated });
        break;
      }
    }

    if (complete) {
      await cacheDelete("cron:notifications:cursor:v1");
    }

    // Kai's own messages come last and never fail the run.
    let coachFirst = 0;
    if (complete && budget.hasTimeFor(10_000)) {
      coachFirst = await sendCoachFirstMessages(admin, now).catch((error) => {
        logger.warn("coach-first pass failed", { error: error instanceof Error ? error.message : "unknown" });
        return 0;
      });
    }

    logger.info("cron notifications run", {
      candidates: totalCandidates,
      created: totalCreated,
      complete,
      resumedFromCursor: Boolean(saved),
    });

    const payload = {
      ranAt: now.toISOString(),
      candidates: totalCandidates,
      created: totalCreated,
      coachFirst,
      complete,
      resumedFromCursor: Boolean(saved),
    };

    await recordCronRun("notifications", "ok", payload);

    return payload;
  } catch (error) {
    await recordCronRun("notifications", "error", {
      message: error instanceof Error ? error.message : "unknown",
    });
    logger.error("cron notifications failed", {
      error: error instanceof Error ? error.message : "unknown",
    });
    throw error;
  }
});
