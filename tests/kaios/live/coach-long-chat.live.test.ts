/**
 * LIVE long-chat eval (lib/kaios/eval/long-chat.ts). EVAL_COACH picks one
 * coach, EVAL_OUT_DIR the output folder. Skips without ANTHROPIC_API_KEY.
 */
import { expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { LONG_CHATS, runLongChat } from "@/lib/kaios/eval/long-chat";
import { liveCredentials, skipReason } from "./credentials";

const ONLY = process.env.EVAL_COACH?.trim().toLowerCase();
const OUT_DIR = process.env.EVAL_OUT_DIR?.trim() || join(process.cwd(), "kaios/live-evidence");

it("holds up over a twelve-message chat", async () => {
  if (!liveCredentials().anthropic) {
    console.warn(skipReason("anthropic"));
    return;
  }
  const coaches = LONG_CHATS.map((s) => s.coach).filter((c) => !ONLY || c === ONLY);
  const rows = await Promise.all(coaches.map((c) => runLongChat(c)));
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, `coach-long-chat${ONLY ? `-${ONLY}` : ""}.json`), JSON.stringify(rows, null, 2));
  expect(rows.every((r) => r.chat.every((c) => c.coach.length > 0))).toBe(true);
}, 900_000);
