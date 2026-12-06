/**
 * K-027: a retried send (same idempotency key) replayed the newest coach
 * message of the thread, which could answer a different question. Replay must
 * return only the reply linked to that user message, or nothing.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import {
  K011_LEGACY_BEFORE,
  SHAPES,
  bootSupabaseLike,
  createAuthUser,
  type ShapeDb,
} from "./helpers/pglite-supabase";
import { makeFakeSupabaseClient } from "./helpers/fake-supabase-client";

vi.mock("server-only", () => ({}));

import { findCoachReplyTo } from "@/lib/services/chat.service";

const USER = "40000000-0000-4000-8000-000000000027";
const M1 = "50000000-0000-4000-8000-000000000001";
const M2 = "50000000-0000-4000-8000-000000000002";
const M3 = "50000000-0000-4000-8000-000000000003";
const R1 = "60000000-0000-4000-8000-000000000001";
const R3 = "60000000-0000-4000-8000-000000000003";

describe.each(SHAPES)("chat replay matches the reply on the $name shape (K-027)", ({ legacy }) => {
  let s: ShapeDb;

  beforeAll(async () => {
    s = await bootSupabaseLike({ legacy, legacyBefore: K011_LEGACY_BEFORE });
    await createAuthUser(s.db, USER, "k027@db-shape.test");
    const msg = (id: string, sender: string, content: string, replyTo: string | null, ago: string) =>
      s.db.query(
        `insert into public.chat_messages (id, user_id, coach_id, thread_type, sender, message_type, content, reply_to_message_id, created_at)
         values ($1, $2, 'maya', 'direct', $3, 'text', $4, $5, now() - $6::interval)`,
        [id, USER, sender, content, replyTo, ago],
      );
    await msg(M1, "user", "How much protein in eggs?", null, "5 minutes");
    await msg(R1, "coach", "About 6 g per egg.", M1, "4 minutes");
    await msg(M2, "user", "And in oats?", null, "3 minutes");
    await msg(M3, "user", "What about rice?", null, "2 minutes");
    await msg(R3, "coach", "Rice has about 4 g per cup.", M3, "1 minute");
  }, 60_000);

  afterAll(async () => {
    await s?.db.close();
  });

  const admin = () =>
    makeFakeSupabaseClient(s.db, { role: "service_role" }) as unknown as Parameters<typeof findCoachReplyTo>[0];

  it("returns the reply linked to the retried message", async () => {
    const reply = await findCoachReplyTo(admin(), { userId: USER, coachId: "maya" }, M1);
    expect(reply?.id).toBe(R1);
  });

  it("returns nothing when that message has no reply yet, not the newest coach message", async () => {
    expect(await findCoachReplyTo(admin(), { userId: USER, coachId: "maya" }, M2)).toBeNull();
  });

  it("returns nothing without a stored user message", async () => {
    expect(await findCoachReplyTo(admin(), { userId: USER, coachId: "maya" }, null)).toBeNull();
  });
});

describe("the replay path uses the linked reply (K-027)", () => {
  // K-052 removed the legacy pipeline, so one replay path is left.
  it("chat.service has no 'newest coach message' replay left", () => {
    const src = readFileSync(join(process.cwd(), "lib/services/chat.service.ts"), "utf8");
    expect(src.match(/findCoachReplyTo\(admin, params, existingUserId\)/g)?.length).toBe(1);
  });
});
