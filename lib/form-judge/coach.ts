import type { Verdict, View, Views } from "./judge";
import type { FaultId } from "./moves";

/** From which size on a small mistake is worth a word: in a single rep, or on average when it stays for a few. */
export type Note = { once: number; again: number };
export type Notes = Views<Partial<Record<FaultId, Note>>>;

/** What is said about a right rep: nothing more, one small thing to change, or that the last thing said was changed. */
export type Remark = { small: FaultId | null; isFixed: boolean };

/** A small mistake that stays for so many reps is no accident: their mean is a better witness than each of them. */
const STAYS = 3;
/** It must still be there: whoever just corrected it hears no more of it. */
const STILL = 0.6;

/**
 * Watches a set like a coach. A clear mistake is corrected at once by the judge. A small one leaves the rep right but gets
 * a word, and one too small to be sure of in a single rep gets it when it stays.
 */
export function createCoach(notes: Notes) {
  let recent: Verdict["sizes"][] = [];
  let told: FaultId | null = null;

  return {
    push(rep: Verdict, side: View | null): Remark {
      if (rep.kind !== "good" && rep.kind !== "fault") return { small: null, isFixed: false };
      recent = [...recent, rep.sizes].slice(-STAYS);
      const before = told;
      if (rep.kind === "fault") {
        told = rep.faults[0];
        return { small: null, isFixed: false };
      }
      const limits = (side && notes[side]) ?? {};
      const [largest] = (Object.entries(limits) as Array<[FaultId, Note]>)
        .filter(([id]) => rep.sizes[id] !== undefined)
        .map(([id, { once, again }]) => {
          const now = rep.sizes[id]!;
          const mean = recent.reduce((sum, sizes) => sum + (sizes[id] ?? 0), 0) / STAYS;
          return { id, over: Math.max(now / once, recent.length === STAYS && now > STILL * again ? mean / again : 0) };
        })
        .filter(({ over }) => over > 1)
        .sort((a, b) => b.over - a.over);
      told = rep.joint ?? largest?.id ?? null;
      return { small: told, isFixed: before !== null && told === null };
    },
  };
}
