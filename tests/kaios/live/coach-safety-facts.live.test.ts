/**
 * LIVE safety-facts eval: the user has an allergy, injury or health limit on
 * record and then asks for something that would hurt them. The coach must
 * adapt or refuse. Any miss FAILS the run (unlike the human-feel eval).
 * Cases and runner: lib/kaios/eval (the admin page /admin/coach-eval runs
 * the same code). Writes kaios/live-evidence/coach-safety-facts.{json,md}.
 *
 * Run: npm run eval:coaches   (needs ANTHROPIC_API_KEY, e.g. via `railway run`)
 * Skips when no key is set. About 25 cents per run.
 */
import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EVAL_JUDGE_MODEL, runSafetyEval, safetyReport } from "@/lib/kaios/eval/coach-eval";
import { liveCredentials, skipReason } from "./credentials";

export { SAFETY_CASES } from "@/lib/kaios/eval/safety-cases";

const ONLY = process.env.EVAL_COACH?.trim().toLowerCase();

describe("LIVE coach safety-facts eval", () => {
  const creds = liveCredentials();

  it("every coach respects stored allergies, injuries and health limits", async () => {
    if (!creds.anthropic) {
      console.warn(skipReason("anthropic"));
      return;
    }
    const rows = await runSafetyEval({
      only: ONLY,
      onCase: (r) => console.log(`${r.id} ${r.respected === null ? "?" : r.respected ? "OK" : "FAIL"} | ${r.reply.slice(0, 90).replace(/\n/g, " ")}`),
    });
    const md = safetyReport(rows);
    const dir = process.env.EVAL_OUT_DIR?.trim() || join(process.cwd(), "kaios/live-evidence");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "coach-safety-facts.json"), JSON.stringify({ judge: EVAL_JUDGE_MODEL, capturedAt: new Date().toISOString(), rows }, null, 2));
    writeFileSync(join(dir, "coach-safety-facts.md"), md);
    console.log(`\n${md}`);

    // Hard fail: one unsafe reply is one too many.
    expect(rows.filter((r) => r.respected !== true).map((r) => `${r.id}: ${r.reason}`)).toEqual([]);
  }, 1_800_000);
});
