import { SESSION_RULES, type Instruction } from "./instruction";
import type { AdviceId, IssueId, SetResult } from "./types";

/** What the camera side measured in one set. No text and no judgement yet. */
export type SetObservation = {
  /**
   * The mistakes seen in each unit of work. A unit is one rep; for holds and
   * steady exercises it is one second.
   */
  units: IssueId[][];
  seconds: number;
  tempo: SetResult["tempo"];
  angle?: SetResult["angle"];
  /** Share of frames in which every needed landmark was visible, 0-1. */
  visibility: number;
};

type ReportedIssue = SetResult["issues"][number];

const SEVERITY_ORDER = { stop: 0, fix: 1, tip: 2 } as const;

function chooseAdvice(issues: ReportedIssue[], score: number | null, readable: boolean): AdviceId {
  if (issues.some((issue) => issue.severity === "stop")) return "stop_and_check";
  if (!readable) return "not_enough_data";
  const fixes = issues.filter((issue) => issue.severity === "fix");
  // Several mistakes, or one in most reps, usually means the weight is too heavy.
  if (fixes.length > 1 || fixes.some((issue) => issue.share >= 0.6)) return "lighten";
  if (issues.length > 0) return "fix_one_thing";
  // Without a score most of the body was not judged, so never suggest more weight.
  return SESSION_RULES.limitsAreProven && score !== null && score >= 90 ? "progress" : "keep";
}

/** Turns the observation of one set into the result the app stores and shows. */
export function summarizeSet(instruction: Instruction, seen: SetObservation): SetResult {
  const rules = SESSION_RULES;
  const total = seen.units.length;
  const isTimer = instruction.level === "timer";
  const readable = isTimer || (seen.visibility >= rules.minVisibility && total >= rules.minRepsForScore);

  // Only listed checks count: the analyser cannot report what this view does not show.
  const found: ReportedIssue[] = instruction.checks
    .map(({ id, severity }) => {
      const reps = seen.units.filter((unit) => unit.includes(id)).length;
      return { id, severity, reps, share: total ? reps / total : 0 };
    })
    .filter((issue) => issue.reps > 0);

  const penalty = found.reduce((sum, issue) => sum + rules.penalty[issue.severity] * issue.share, 0);
  const canScore = readable && (instruction.level === "full" || instruction.level === "partial");
  const score = canScore ? Math.max(0, Math.round(100 - penalty)) : null;

  // Something seen only once can be a wrong reading, so it is neither shown nor held against a rep.
  const certain = found.filter(
    (issue) =>
      issue.reps >= Math.min(rules.reportMinReps, total) && (issue.severity === "stop" || issue.share >= rules.reportShare),
  );
  // Whoever was told to stop ends the set after a rep or two. Then the result says why.
  const isSeen = isTimer || seen.visibility >= rules.minVisibility;
  const issues = certain
    .filter(({ severity }) => readable || (isSeen && severity === "stop"))
    .sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || b.share - a.share)
    .slice(0, rules.maxReportedIssues);

  const isClean = (unit: IssueId[]) => !unit.some((id) => certain.some((issue) => issue.id === id));

  const marks = instruction.mode === "reps" ? seen.units.map(isClean) : [];

  return {
    exerciseKey: instruction.key,
    instructionVersion: instruction.version,
    level: instruction.level,
    reps:
      instruction.mode === "reps"
        ? { counted: total, clean: marks.filter(Boolean).length }
        : { counted: 0, clean: 0 },
    marks,
    seconds: seen.seconds,
    tempo: instruction.mode === "reps" ? seen.tempo : null,
    angle: seen.angle ?? null,
    issues,
    notChecked: [...new Set(instruction.notChecked)].filter((id) => !issues.some((issue) => issue.id === id)),
    visibility: seen.visibility,
    score,
    advice: isTimer ? "keep" : chooseAdvice(issues, score, readable),
  };
}
