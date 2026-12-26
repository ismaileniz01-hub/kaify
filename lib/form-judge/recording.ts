import type { Frame } from "@/lib/form-coach/frame";
import type { Verdict } from "./judge";
import type { MoveId } from "./moves";

/**
 * Joint positions of one set, kept only in the memory of the page. The person can share it by hand to show where the
 * judge was wrong. It holds no picture, no name and no clock time.
 */
export type Recording = {
  version: 1;
  move: MoveId;
  /** Width of the picture divided by its height. */
  aspect: number;
  /** Milliseconds since the start, then x, y, sureness and x, y, z in space of every point. Null: nobody was seen. */
  frames: Array<{ t: number; points: number[][] } | { t: number; points: null }>;
  reps: Array<{ from: number; to: number; kind: Verdict["kind"]; faults: string[]; small: string | null; limb: string; /** The person says this was judged wrong. */ isWrong: boolean }>;
  /** What was taken for another movement and not counted. */
  refused: Array<{ from: number; to: number; reason: Verdict["reason"] }>;
};

/** Five minutes at 25 pictures per second. */
const MOST = 7_500;
const short = (value: number) => Math.round(value * 1000) / 1000;

export function createRecorder(move: MoveId) {
  const frames: Recording["frames"] = [];
  let began: number | null = null;
  let aspect = 1;
  return {
    push(frame: Frame | null, t: number, wide: number) {
      began ??= t;
      aspect = short(wide);
      if (frames.length >= MOST) return;
      const points = frame && frame.points.map(({ x, y, v }, i) => [x, y, v, frame.world[i].x, frame.world[i].y, frame.world[i].z].map(short));
      frames.push({ t: Math.round(t - began), points });
    },
    finish(reps: Verdict[], refused: Verdict[] = []): Recording {
      const at = (t: number) => Math.round(t - (began ?? 0));
      const span = ({ t, seconds }: Verdict) => ({ from: at(t - seconds * 1000), to: at(t) });
      return {
        version: 1, move, aspect, frames,
        reps: reps.map((rep) => ({ ...span(rep), kind: rep.kind, faults: rep.faults, small: rep.small, limb: rep.limb, isWrong: false })),
        refused: refused.map((rep) => ({ ...span(rep), reason: rep.reason })),
      };
    },
  };
}

/** Marks what the person said and offers the file to the share sheet, or saves it where there is none. */
export async function shareRecording(recording: Recording, wrong: ReadonlySet<number>) {
  const marked = { ...recording, reps: recording.reps.map((rep, i) => ({ ...rep, isWrong: wrong.has(i) })) };
  const file = new File([JSON.stringify(marked)], `form-${recording.move}.json`, { type: "application/json" });
  if (navigator.canShare?.({ files: [file] })) {
    // Closing the share sheet is no error.
    await navigator.share({ files: [file] }).catch(() => undefined);
    return;
  }
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  URL.revokeObjectURL(link.href);
}
