import shapes from "./exercise-demos.json";

/** Exercises that are done exactly like another one share its film. */
const SAME: Record<string, string> = {
  "home.side_lateral_raise": "gym.lateral_raise",
  "gym.front_raise": "home.front_raise",
  "gym.leg_raise": "home.leg_raises",
  "gym.flutter_kicks": "home.flutter_kicks",
  "gym.dumbbell_curl": "home.bicep_curls",
  "gym.hammer_curl": "home.hammer_curls",
};

export type ExerciseDemo = {
  video: string;
  /** The first picture, shown until the film runs. */
  poster: string;
  /** Wider than high: done lying down or on the hands. */
  isWide: boolean;
};

/** The short film that shows how an exercise is done right. `key` is that of the library, with or without its prefix. */
export function demoOf(key: string): ExerciseDemo | null {
  const short = key.replace(/^library\.ex\./, "");
  const id = SAME[short] ?? short;
  const shape = (shapes as Record<string, string>)[id];
  if (!shape) return null;
  const file = `/demos/${id.replace(".", "-")}`;
  return { video: `${file}.mp4`, poster: `${file}.webp`, isWide: shape === "wide" };
}
