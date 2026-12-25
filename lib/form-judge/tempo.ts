import type { ReadyId } from "./moves";
import type { Swing } from "./swings";

/**
 * The way of a rep that lets the weight or the body down (0 is the first, as in a squat, 1 the second, as in a curl), and
 * the milliseconds for its middle part under which it was let go. Set between dropped reps of the lab and real people, who
 * are quick with light weights. A deadlift may be put down fast.
 */
const DOWN: Partial<Record<string, readonly [way: 0 | 1, least: number]>> = {
  squat: [0, 240],
  sidelunge: [0, 235],
  thrust: [1, 245],
  bridge: [1, 230],
  legext: [1, 220],
  legraise: [1, 210],
  press: [1, 200],
  raise: [1, 190],
  curl: [1, 190],
  hangraise: [1, 190],
  pullup: [1, 173],
} satisfies Partial<Record<ReadyId, readonly [0 | 1, number]>>;
/** With fewer pictures of a rep the speed is a guess. */
const FEWEST_FRAMES = 8;

/** 0-1, above a half the weight was dropped more than lowered. */
export function dropOf(move: string, { pace }: Pick<Swing, "pace">, frames: number): number {
  const down = DOWN[move];
  if (!down || frames < FEWEST_FRAMES) return 0;
  const [way, least] = down;
  return Math.min(1, least / (2 * pace[way]));
}
