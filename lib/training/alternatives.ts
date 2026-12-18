import { EXERCISES } from "@/lib/form-coach/exercises";
import type { MuscleId, PatternId } from "@/lib/form-coach/types";
import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";

const PREFIX = "library.ex.";

type Tool = "barbell" | "dumbbell" | "cable" | "machine" | "body";

/** What the exercise needs, read from its key. Someone who cannot do an exercise often lacks the equipment. */
function toolOf(key: string): Tool {
  // Read first: the name of the machine is also the name of a body weight exercise.
  if (key.endsWith("assisted_pull_up")) return "machine";
  if (/cable|pulldown|pushdown|face_pull|bayesian/.test(key)) return "cable";
  if (/machine|leg_press|leg_extension|leg_curl|hack_squat|calf_raise|preacher/.test(key)) return "machine";
  if (/dumbbell|hammer|arnold|lateral|front_raise|rear_delt|bicep_curls|fly|spider|goblet|step_up/.test(key)) return "dumbbell";
  if (/pull_up|pushups|dips|raises?$|sit_up|crunch|plank/.test(key) || key.includes(".home.")) return "body";
  return "barbell";
}

/** Muscles that are trained together anyway. */
const REGIONS: readonly (readonly MuscleId[])[] = [
  ["chest", "upper_chest", "lower_chest"],
  ["shoulders", "front_delts", "side_delts", "rear_delts"],
  ["lats", "mid_back", "upper_back", "rear_delts"],
  ["upper_back", "traps"],
  ["glutes", "side_glutes", "hamstrings"],
  ["quads", "glutes"],
  ["calves", "deep_calves"],
  ["abs", "obliques"],
  ["forearms", "grip"],
];
const near = (a: MuscleId, b: MuscleId) => REGIONS.some((region) => region.includes(a) && region.includes(b));

/** Movements that feel alike: a press replaces a press better than a fly does. */
const KINDS: readonly (readonly PatternId[])[] = [
  ["lying_press", "tilted_press", "close_press", "machine_press", "floor_press", "push_up", "bench_dip"],
  ["fly_lying", "fly_standing", "pec_deck"],
  ["overhead_press", "shoulder_press", "pike_push_up", "dolphin", "wall_walk"],
  ["raise", "upright_row", "rear_raise"],
  ["rear_raise", "face_pull", "prone_sweep"],
  ["vertical_pull", "straight_arm_pull"],
  ["row", "seated_row", "bent_row"],
  ["squat", "hack_squat", "leg_press", "lunge", "step_up", "jump_squat", "side_lunge"],
  ["hip_hinge", "floor_pull", "rack_pull", "back_extension"],
  ["bridge", "hip_thrust", "kickback_leg"],
  ["pushdown", "extension", "kickback_arm"],
  ["crunch", "cable_crunch", "sit_up", "bicycle"],
  ["leg_raise", "hanging_leg_raise", "flutter", "dragon_flag"],
  ["plank", "plank_jack", "climber"],
];

/** How well `to` does the job of `from`: the same main muscles first, then the same kind of movement. */
function fit(from: string, to: string): number {
  const [a, b] = [EXERCISES[from.slice(PREFIX.length)], EXERCISES[to.slice(PREFIX.length)]];
  if (!a || !b) return 0;
  const same = a.muscles.main.filter((muscle) => b.muscles.main.includes(muscle)).length;
  const close = a.muscles.main.filter(
    (muscle) => !b.muscles.main.includes(muscle) && b.muscles.main.some((other) => near(muscle, other)),
  ).length;
  if (same + close === 0) return 0;
  const helpers = a.muscles.helpers.filter((muscle) => [...b.muscles.main, ...b.muscles.helpers].includes(muscle)).length;
  const foreign = b.muscles.main.filter(
    (muscle) => ![...a.muscles.main, ...a.muscles.helpers].some((known) => known === muscle || near(known, muscle)),
  ).length;
  return (
    (4 * same + 2.2 * close) / a.muscles.main.length +
    // Work that the first exercise does not ask for makes the other one less of a replacement.
    -0.6 * foreign +
    helpers / Math.max(2, a.muscles.helpers.length) +
    (a.pattern === b.pattern ? 2.2 : KINDS.some((kind) => kind.includes(a.pattern) && kind.includes(b.pattern)) ? 1.8 : 0) +
    (toolOf(from) !== toolOf(to) ? 0.5 : 0) +
    (b.level === "timer" ? -0.5 : 0)
  );
}

const cache = new Map<string, string[]>();

/** Exercises that serve the same purpose, best first. They need the same place: gym or home. */
export function alternativesFor(exerciseKey: string): string[] {
  const known = cache.get(exerciseKey);
  if (known) return known;
  const groups = exerciseKey.includes(".home.") ? HOME_EXERCISE_GROUPS : GYM_EXERCISE_GROUPS;
  const found = groups
    .flatMap((group) => group.exercises.map(({ key }) => key))
    .filter((key) => key !== exerciseKey)
    .map((key) => ({ key, score: fit(exerciseKey, key) }))
    .filter(({ score }) => score > 1)
    .sort((a, b) => b.score - a.score)
    .map(({ key }) => key);
  cache.set(exerciseKey, found);
  return found;
}

/** The next best one after `current`, seen from the exercise that was planned. Ends at the planned one again. */
export function nextAlternative(planned: string, current: string): string {
  const circle = [planned, ...alternativesFor(planned).slice(0, 6)];
  return circle[(circle.indexOf(current) + 1) % circle.length];
}
