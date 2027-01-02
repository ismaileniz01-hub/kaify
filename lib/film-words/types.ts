import type { MuscleId } from "@/lib/form-coach/types";

/** The number of a line in `text/<lang>.json`, or a line with a value such as "Knees at {0}". */
export type LineRef = number | [line: number, value: string];
/** Per thousand of the width and the height of the picture; 0 where the point cannot be seen. */
export type Mark = [x: number, y: number] | 0;

/** What a film says, and where it says it. Marks are kept ten times a second. */
export type FilmScript = {
  tag: "grip" | "hands" | "feet" | "setup";
  /** The movement, breathing, the grip, the mistake, the correction, and the cue for the muscles. */
  t: [LineRef[], LineRef[], LineRef[], LineRef[], LineRef[], LineRef];
  mus: MuscleId[];
  /** Under "wrong" and "right"; angles are written out. */
  badge: [LineRef | string, LineRef | string];
  /** The strained place, and its name. */
  x: LineRef | MuscleId;
  strain: { from: number; at: Mark[]; seen: number[]; shift: [number, number] };
  /** How clearly the two badges are seen while both forms play side by side. */
  split: { from: number; wrong: number[]; right: number[]; cap: number };
  pins: { from: number; list: Array<{ name: number | MuscleId; main: boolean; shift: [number, number]; time: [number, number]; at: Mark[] }> };
};

export type FilmText = {
  isRtl: boolean;
  /** The six captions: small tag, large line, small line. */
  captions: Array<{ tag: string; big: string; small: string }>;
  wrong: string;
  right: string;
  badge: [string, string];
  strain: string;
  pins: string[];
};
