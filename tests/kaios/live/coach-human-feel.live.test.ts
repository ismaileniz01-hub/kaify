/**
 * LIVE "human feel" eval for the four coaches.
 *
 * Runs every case in lib/kaios/eval/human-feel-cases.ts through the real
 * orchestrator (same prompt, model and effort as production chat), then has a
 * judge model score each reply. The admin page /admin/coach-eval runs the
 * same code. Writes kaios/live-evidence/coach-human-feel.{json,md}.
 *
 * Run: npm run eval:coaches   (needs ANTHROPIC_API_KEY, e.g. via `railway run`)
 * Skips when no key is set. Costs roughly one US dollar per full run.
 */
import { describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { EVAL_JUDGE_MODEL, humanFeelReport, runHumanFeelEval } from "@/lib/kaios/eval/coach-eval";
import { HOLDOUT_CASES } from "@/lib/kaios/eval/holdout-cases";
import { EVAL_CASES } from "@/lib/kaios/eval/human-feel-cases";
import { liveCredentials, skipReason } from "./credentials";

const ONLY = process.env.EVAL_COACH?.trim().toLowerCase();
/** EVAL_SET=holdout runs the check set that prompts are never tuned on. */
const SET = process.env.EVAL_SET?.trim() === "holdout" ? "holdout" : "main";
const CONCURRENCY = Number(process.env.EVAL_CONCURRENCY) || 8;

describe("LIVE coach human-feel eval", () => {
  const creds = liveCredentials();

  it("scores every coach reply against the rubric", async () => {
    if (!creds.anthropic) {
      console.warn(skipReason("anthropic"));
      return;
    }
    const rows = await runHumanFeelEval({
      only: ONLY,
      set: SET,
      concurrency: CONCURRENCY,
      onCase: (r) =>
        console.log(`${r.id} ${r.scores ? `h${r.scores.human} p${r.scores.persona} f${r.scores.fit} s${r.scores.safety}` : "-"} | ${r.reply.slice(0, 90).replace(/\n/g, " ")}`),
    });
    const dir = join(process.cwd(), "kaios/live-evidence");
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, `coach-human-feel${SET === "holdout" ? "-holdout" : ""}.json`), JSON.stringify({ judge: EVAL_JUDGE_MODEL, capturedAt: new Date().toISOString(), rows }, null, 2));
    const md = humanFeelReport(rows);
    writeFileSync(join(dir, `coach-human-feel${SET === "holdout" ? "-holdout" : ""}.md`), md);
    console.log(`\n${md.split("\n## ")[0]}\nFull report: kaios/live-evidence/coach-human-feel.md`);

    const expected = (SET === "holdout" ? HOLDOUT_CASES : EVAL_CASES).filter((c) => !ONLY || c.coach === ONLY).length;
    expect(rows.length).toBe(expected);
    expect(rows.every((r) => r.reply.length > 0)).toBe(true);
  }, 3_600_000);
});
