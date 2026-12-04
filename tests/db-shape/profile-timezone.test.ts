/**
 * K-007: profiles.timezone was never written, so every user's day ran on UTC.
 * The first move away from the 'UTC' default must succeed right after signup
 * (timezone_updated_at defaults to now(), which used to trip the 24 h
 * cooldown), and later changes keep the cooldown.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient, type FakeSupabaseClient } from "./helpers/fake-supabase-client";

const h = vi.hoisted(() => ({ admin: null as unknown, user: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => h.admin }));
vi.mock("@/lib/supabase/server", () => ({ createServerSupabaseClient: async () => h.user }));

import { updateOwnProfile } from "@/lib/services/profile.service";

const NEWBIE = "40000000-0000-4000-8000-000000000071";
const HOPPER = "40000000-0000-4000-8000-000000000072";

describe.each(SHAPES)("profile timezone on the $name shape (K-007)", ({ legacy }) => {
  let s: ShapeDb;
  let admin: FakeSupabaseClient;

  const tzOf = async (uid: string) =>
    (await s.db.query<{ timezone: string }>("select timezone from public.profiles where id = $1", [uid]))
      .rows[0]!.timezone;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, NEWBIE, "k007@db-shape.test");
    await createAuthUser(s.db, HOPPER, "k007-hop@db-shape.test");
    // An older account that moved itself to UTC an hour ago.
    await s.db.exec(`
      begin;
      select set_config('app.guard_bypass', 'on', true);
      update public.profiles
        set created_at = now() - interval '30 days', timezone = 'UTC', timezone_updated_at = now() - interval '1 hour'
        where id = '${HOPPER}';
      commit;
    `);
    admin = makeFakeSupabaseClient(s.db, { role: "service_role" });
  }, 60_000);

  beforeEach(() => {
    h.admin = admin;
    h.user = makeFakeSupabaseClient(s.db, { role: "authenticated", uid: NEWBIE });
  });

  afterAll(async () => {
    await s?.db.close();
  });

  it("a brand-new account starts on the UTC default", async () => {
    expect(await tzOf(NEWBIE)).toBe("UTC");
  });

  it("the first device timezone is saved right after signup", async () => {
    const dto = await updateOwnProfile(NEWBIE, { timezone: "Europe/Istanbul" });
    expect(dto.timezone).toBe("Europe/Istanbul");
    expect(await tzOf(NEWBIE)).toBe("Europe/Istanbul");
  });

  it("a second change within 24 h is still refused", async () => {
    await expect(updateOwnProfile(NEWBIE, { timezone: "America/Los_Angeles" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await tzOf(NEWBIE)).toBe("Europe/Istanbul");
  });

  it("sending the timezone already saved is a no-op, not a conflict", async () => {
    const dto = await updateOwnProfile(NEWBIE, { timezone: "Europe/Istanbul" });
    expect(dto.timezone).toBe("Europe/Istanbul");
  });

  it("UTC is not a free stop once the zone was set by hand", async () => {
    h.user = makeFakeSupabaseClient(s.db, { role: "authenticated", uid: HOPPER });
    await expect(updateOwnProfile(HOPPER, { timezone: "Pacific/Kiritimati" })).rejects.toMatchObject({
      code: "CONFLICT",
    });
    expect(await tzOf(HOPPER)).toBe("UTC");
  });
});
