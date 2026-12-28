import { GYM_EXERCISE_GROUPS, HOME_EXERCISE_GROUPS } from "@/lib/exercise-library";
import { TURKISH_EXERCISE_NAMES } from "@/lib/training/turkish-names";

/**
 * Alex writes exercise names as text, in the user's language or in English. This finds the entry of the
 * exercise library behind such a name, so that the camera knows what to watch without asking.
 */

/** Common names that differ from the library's own. Left: words that must all be there. */
const ALIASES: ReadonlyArray<readonly [words: string, key: string]> = [
  ["incline dumbbell press", "gym.incline_dumbbell_bench_press"],
  ["incline press", "gym.incline_bench_press"],
  ["decline press", "gym.decline_bench_press"],
  ["close grip bench", "gym.close_grip_bench_press"],
  ["chest press", "gym.chest_press_machine"],
  ["pec deck", "gym.pec_deck_machine"],
  ["machine fly", "gym.pec_deck_machine"],
  ["cable fly", "gym.cable_chest_fly"],
  ["crossover", "gym.cable_crossover"],
  ["dumbbell press", "gym.dumbbell_bench_press"],
  ["dumbbell bench", "gym.dumbbell_bench_press"],
  ["bench", "gym.bench_press"],
  ["bench press", "gym.bench_press"],
  ["ohp", "gym.overhead_press"],
  ["military press", "gym.overhead_press"],
  ["barbell shoulder press", "gym.overhead_press"],
  ["shoulder press", "gym.dumbbell_shoulder_press"],
  ["omuz press", "gym.dumbbell_shoulder_press"],
  ["omuz presi", "gym.dumbbell_shoulder_press"],
  ["side raise", "gym.lateral_raise"],
  ["side lateral raise", "gym.lateral_raise"],
  ["yan acis", "gym.lateral_raise"],
  ["on acis", "gym.front_raise"],
  ["reverse fly", "gym.rear_delt_fly"],
  ["rear delt", "gym.rear_delt_fly"],
  ["reverse pec deck", "gym.rear_delt_fly"],
  ["pulldown", "gym.lat_pulldown"],
  ["cable row", "gym.seated_cable_row"],
  ["seated row", "gym.seated_cable_row"],
  ["barbell row", "gym.bent_over_row"],
  ["bent row", "gym.bent_over_row"],
  ["bb row", "gym.bent_over_row"],
  ["dumbbell row", "gym.single_arm_dumbbell_row"],
  ["db row", "gym.single_arm_dumbbell_row"],
  ["tbar row", "gym.t_bar_row"],
  ["t bar", "gym.t_bar_row"],
  ["barfiks", "gym.pull_up"],
  ["chin up", "gym.pull_up"],
  ["assisted chin up", "gym.assisted_pull_up"],
  ["band pull up", "gym.assisted_pull_up"],
  ["yardimli barfiks", "gym.assisted_pull_up"],
  ["destekli barfiks", "gym.assisted_pull_up"],
  ["dumbbell rdl", "gym.dumbbell_romanian_deadlift"],
  ["dumbbell romanian", "gym.dumbbell_romanian_deadlift"],
  ["rdl", "gym.romanian_deadlift"],
  ["romanian", "gym.romanian_deadlift"],
  ["stiff leg deadlift", "gym.romanian_deadlift"],
  ["sumo", "gym.sumo_deadlift"],
  ["hack", "gym.hack_squat"],
  ["bulgarian", "gym.bulgarian_split_squat"],
  ["split squat", "gym.bulgarian_split_squat"],
  ["jump squat", "home.jump_squats"],
  ["goblet", "gym.goblet_squat"],
  ["air squat", "home.bodyweight_squat"],
  ["body weight squat", "home.bodyweight_squat"],
  ["vucut agirligiyla squat", "home.bodyweight_squat"],
  ["vucut agirligi squat", "home.bodyweight_squat"],
  // The same word means another exercise at home; the place decides between the two.
  ["squat", "home.bodyweight_squat"],
  ["squat", "gym.barbell_squat"],
  ["back squat", "gym.barbell_squat"],
  ["walking lunge", "gym.lunge"],
  ["side lunge", "home.side_lunges"],
  ["curtsy", "home.curtsy_lunges"],
  ["seated calf", "gym.seated_calf_raise"],
  ["calf raise", "gym.standing_calf_raise"],
  ["abduction", "gym.hip_abduction_machine"],
  ["glute kickback", "gym.cable_glute_kickback"],
  ["glute bridge", "home.glute_bridges"],
  ["preacher", "gym.preacher_curl"],
  ["ez bar curl", "gym.barbell_curl"],
  ["biceps curl", "gym.dumbbell_curl"],
  ["bicep curl", "gym.dumbbell_curl"],
  ["reverse wrist curl", "gym.reverse_wrist_curl"],
  ["wrist curl", "gym.wrist_curl"],
  ["rope pushdown", "gym.triceps_pushdown"],
  ["pushdown", "gym.triceps_pushdown"],
  ["overhead extension", "gym.overhead_triceps_extension"],
  ["french press", "gym.overhead_triceps_extension"],
  ["skullcrusher", "gym.skull_crusher"],
  ["lying triceps extension", "gym.skull_crusher"],
  ["kickback", "gym.dumbbell_kickbacks"],
  ["bench dip", "home.triceps_dips"],
  ["diamond", "home.diamond_pushups"],
  ["pike", "home.pike_pushups"],
  ["push up", "home.push_ups"],
  ["sinav", "home.push_ups"],
  ["kneeling push up", "home.knee_pushups"],
  ["dizde sinav", "home.knee_pushups"],
  ["diz ustu sinav", "home.knee_pushups"],
  ["diz sinav", "home.knee_pushups"],
  ["incline push up", "home.chair_pushups"],
  ["mekik", "gym.weighted_crunch"],
  ["crunch", "gym.weighted_crunch"],
  ["bicycle", "home.bicycle_crunches"],
  ["mountain climber", "home.mountain_climbers"],
  ["plank", "gym.plank_with_plate"],
  ["hanging knee raise", "gym.hanging_leg_raise"],
  ["hanging leg raise", "gym.hanging_leg_raise"],
  ["leg raise", "gym.leg_raise"],
  ["russian twist", "gym.russian_twist_weighted"],
  ["back extension", "gym.hyperextension_weighted"],
  ["hyperextension", "gym.hyperextension_weighted"],
  ["shrug", "gym.dumbbell_shrug"],
  ["farmer", "gym.farmers_walk"],
  ["farmer walk", "gym.farmers_walk"],
  ["inverted row", "home.inverted_rows"],
  ["wall sit", "home.wall_sit"],
];

/** Words that make it another movement than the library entry without them. */
const TELLING = ["front squat", "good morning", "smith", "wall push", "box jump", "burpee", "clean", "snatch", "thruster", "swing", "pullover"];
const CARDIO = /\b(cardio|kardiyo|zone ?2|walk(ing)?|treadmill|kosu|yuruyus|bisiklet|bike|cycling|rower|running|jog(ging)?|hiit|elliptical|stretch(ing)?|esneme|warm ?up|isinma|jump rope|ip atlama)\b/;
const SHORT: Record<string, string> = { db: "dumbbell", bb: "barbell", dumbell: "dumbbell", dambil: "dumbbell", halter: "barbell", ups: "up", one: "single" };
const EMPTY = new Set(["with", "the", "on", "a", "and", "ile", "weighted", "machine", "makine", "makinesi", "or", "of"]);

const plain = (text: string): string =>
  text
    .replace(/\([^)]*\)/g, " ")
    .replace(/['’]s\b/g, "")
    .toLocaleLowerCase("en")
    .replace(/ı/g, "i")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/(\p{L})-(\p{L})/gu, "$1 $2")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    // "pushups" and "push-ups" are the same two words.
    .replace(/\b(push|pull|chin|sit|step)(ups?)\b/g, "$1 $2")
    .trim();

const wordsOf = (text: string): string[] =>
  plain(text)
    .split(" ")
    .map((word) => SHORT[word] ?? word)
    // "curls" and "curl", but not "press".
    .map((word) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word))
    .filter((word) => word && !EMPTY.has(word));

type Entry = { key: string; words: string[]; isAlias: boolean };

const KEYS = [...GYM_EXERCISE_GROUPS, ...HOME_EXERCISE_GROUPS].flatMap((group) => group.exercises.map(({ key }) => key));

/** Is this line cardio or stretching, which is done by the clock? */
export const isByTheClock = (name: string): boolean => CARDIO.test(plain(name));

/** `nameOf` gives the library's name for a key in the user's language. */
export function createExerciseMatcher(nameOf: (key: string) => string) {
  const entries: Entry[] = [
    ...KEYS.flatMap((key) => [
      { key, words: wordsOf(nameOf(key)), isAlias: false },
      { key, words: wordsOf(key.split(".").at(-1)!.replace(/_/g, " ")), isAlias: false },
    ]),
    ...Object.entries(TURKISH_EXERCISE_NAMES).map(([key, name]) => ({ key: `library.ex.${key}`, words: wordsOf(name), isAlias: false })),
    ...ALIASES.map(([words, key]) => ({ key: `library.ex.${key}`, words: wordsOf(words), isAlias: true })),
  ].filter(({ words }) => words.length > 0);

  return (name: string, place: "gym" | "home" = "gym"): string | null => {
    const text = plain(name);
    if (!text) return null;
    if (TELLING.some((word) => text.includes(word))) return null;
    const words = new Set(wordsOf(name));
    let best: { key: string; score: number } | null = null;
    for (const { key, words: wanted, isAlias } of entries) {
      const shared = wanted.filter((word) => words.has(word)).length;
      if (shared < wanted.length && (isAlias || shared < 2)) continue;
      // The share of words both have; a name that says more than the entry is a little less certain.
      const score = (2 * shared) / (wanted.length + words.size) + (key.includes(`.${place}.`) ? 0.05 : 0) + (isAlias && shared > 1 ? 0.08 : 0);
      if ((shared === wanted.length || score >= 0.78) && (!best || score > best.score)) best = { key, score };
    }
    // "Walking lunges" is an exercise, "incline walk" is not.
    if (best && best.score < 0.9 && isByTheClock(name)) return null;
    return best?.key ?? null;
  };
}
