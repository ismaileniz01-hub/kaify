import type { Side, Verdict } from "./judge";
import type { FaultId } from "./moves";

/** From which size on a small mistake is worth a word: in a single rep, or when it comes back in the next ones. */
export type Note = { once: number; again: number };
export type Notes = Record<Side, Partial<Record<FaultId, Note>>>;

/** What is said about a right rep: nothing more, one small thing to change, or that the last thing said was changed. */
export type Remark = { small: FaultId | null; isFixed: boolean };

/** A small mistake that comes back within so many reps is no accident. */
const WITHIN = 3;

/**
 * Watches a set like a coach. A clear mistake is corrected at once by the judge. A small one leaves the rep right but gets
 * a word, and one too small to be sure of in a single rep gets it when it comes back.
 */
export function createCoach(notes: Notes) {
  let recent: Verdict["sizes"][] = [];
  let told: FaultId | null = null;

  return {
    push(rep: Verdict, side: Side | null): Remark {
      if (rep.kind !== "good" && rep.kind !== "fault") return { small: null, isFixed: false };
      recent = [...recent, rep.sizes].slice(-WITHIN);
      const before = told;
      if (rep.kind === "fault") {
        told = rep.faults[0];
        return { small: null, isFixed: false };
      }
      const limits = side ? notes[side] : {};
      const [largest] = (Object.entries(limits) as Array<[FaultId, Note]>)
        .filter(([id]) => rep.sizes[id] !== undefined)
        .map(([id, { once, again }]) => {
          const now = rep.sizes[id]!;
          const isBack = recent.slice(0, -1).some((sizes) => (sizes[id] ?? 0) > again);
          return { id, over: now / (isBack ? again : once) };
        })
        .filter(({ over }) => over > 1)
        .sort((a, b) => b.over - a.over);
      told = largest?.id ?? null;
      return { small: told, isFixed: before !== null && told === null };
    },
  };
}
