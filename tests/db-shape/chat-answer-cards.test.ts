/**
 * Ismail's three symptoms on the "add to analytics" card:
 * - typed "hayır" never closed the card, so it asked again after reopening;
 * - tap Yes, then type "evet": saved twice (a second card was confirmed);
 * - the same meal sent again opened a second card for it.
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
vi.mock("@/lib/events/product", async (importOriginal) => ({
  ...((await importOriginal()) as typeof import("@/lib/events/product")),
  emitProductEvent: () => {},
}));

import {
  answerLatestPendingAnalytics,
  createPendingAnalyticsCard,
} from "@/lib/services/analytics-confirmation.service";

const USER = "40000000-0000-4000-8000-000000000067";
const WATER_USER = "40000000-0000-4000-8000-000000000068";
const MEAL = { calories: 520, protein: 32, carbs: 55, fat: 18 };

describe.each(SHAPES)("chat answers and duplicate cards on the $name shape", ({ legacy }) => {
  let s: ShapeDb;

  const rowsOf = async (coach: string, user = USER) =>
    (
      await s.db.query<{ id: string; status: string }>(
        "select id, status from public.analytics_pending_confirmations where user_id = $1 and coach_id = $2 order by created_at",
        [user, coach],
      )
    ).rows;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k067@db-shape.test");
    await createAuthUser(s.db, WATER_USER, "k068@db-shape.test");
  }, 60_000);

  beforeEach(() => {
    h.admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("the same meal again reuses its open card", async () => {
    const first = await createPendingAnalyticsCard({
      userId: USER,
      coachId: "maya",
      source: "chat",
      payload: { summary: "Meal", meal: MEAL },
    });
    const again = await createPendingAnalyticsCard({
      userId: USER,
      coachId: "maya",
      source: "chat",
      payload: { summary: "Meal", meal: { ...MEAL, calories: 520.4 } },
    });
    expect(again.pendingId).toBe(first.pendingId);
    expect(again.reused).toBe(true);
    expect(await rowsOf("maya")).toHaveLength(1);
  });

  it("a typed yes confirms it, and a yes right after saves nothing twice", async () => {
    const yes = await answerLatestPendingAnalytics(USER, "maya", "yes");
    expect(yes.outcome).toBe("confirmed");
    const again = await answerLatestPendingAnalytics(USER, "maya", "yes");
    expect(again.outcome).toBe("already");
    expect((await rowsOf("maya")).map((r) => r.status)).toEqual(["confirmed"]);
  });

  it("a saved meal sent again does not ask again", async () => {
    const card = await createPendingAnalyticsCard({
      userId: USER,
      coachId: "maya",
      source: "chat",
      payload: { summary: "Meal", meal: MEAL },
    });
    expect(card.status).toBe("confirmed");
    expect(await rowsOf("maya")).toHaveLength(1);
  });

  it("a typed no closes Alex's open card", async () => {
    await createPendingAnalyticsCard({
      userId: USER,
      coachId: "alex",
      source: "chat",
      payload: { summary: "Workout", delta: { workoutsCompleted: 1, caloriesBurned: 300 } },
    });
    const no = await answerLatestPendingAnalytics(USER, "alex", "no");
    expect(no.outcome).toBe("rejected");
    expect((await rowsOf("alex")).map((r) => r.status)).toEqual(["rejected"]);
  });

  it("every glass of water gets its own card", async () => {
    await createPendingAnalyticsCard({
      userId: WATER_USER,
      coachId: "maya",
      source: "chat",
      payload: { summary: "Water", delta: { waterLiters: 0.3 } },
    });
    await createPendingAnalyticsCard({
      userId: WATER_USER,
      coachId: "maya",
      source: "chat",
      payload: { summary: "Water", delta: { waterLiters: 0.3 } },
    });
    expect(await rowsOf("maya", WATER_USER)).toHaveLength(2);
  });
});
