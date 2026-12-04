/**
 * K-023: a chat "evet/tamam" confirmed the newest pending analytics card of any
 * coach. Saying "yes" to Alex saved the meal sitting on Maya's card. A chat yes
 * must only confirm a card from the coach the user is talking to.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({ admin: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));

import { confirmLatestPendingAnalytics } from "@/lib/services/analytics-confirmation.service";

const USER = "40000000-0000-4000-8000-000000000023";

describe.each(SHAPES)("chat yes is scoped to the coach on the $name shape (K-023)", ({ legacy }) => {
  let s: ShapeDb;

  const statusOf = async (coach: string) =>
    (
      await s.db.query<{ status: string }>(
        "select status from public.analytics_pending_confirmations where user_id = $1 and coach_id = $2",
        [USER, coach],
      )
    ).rows[0]?.status;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k023@db-shape.test");
    // Maya offered to save a meal; afterwards Alex offered a workout log.
    await s.db.query(
      `insert into public.analytics_pending_confirmations (user_id, coach_id, source, payload, status, created_at)
       values ($1, 'maya', 'chat', $2::jsonb, 'pending', now() - interval '2 minutes'),
              ($1, 'alex', 'chat', $3::jsonb, 'pending', now() - interval '1 minute')`,
      [
        USER,
        JSON.stringify({ summary: "Meal", meal: { calories: 640, protein: 40, carbs: 70, fat: 20 } }),
        JSON.stringify({ summary: "Workout", patch: { workouts_completed: 1 } }),
      ],
    );
  }, 60_000);

  beforeEach(() => {
    h.admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("a yes to Maya confirms Maya's card, not Alex's newer one", async () => {
    const applied = await confirmLatestPendingAnalytics(USER, "maya");
    expect(applied?.summary).toBe("Meal");
    expect(await statusOf("maya")).toBe("confirmed");
    expect(await statusOf("alex")).toBe("pending");
  });

  it("a yes to a coach with no open card confirms nothing", async () => {
    expect(await confirmLatestPendingAnalytics(USER, "kai")).toBeNull();
    expect(await statusOf("alex")).toBe("pending");
  });
});
