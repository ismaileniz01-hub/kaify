import { describe, expect, it } from "vitest";
import { CHANNELS, GLOBALS, STEPS, type Features } from "@/lib/form-judge/features";
import { checkJoints, jointsHidden, STANCE } from "@/lib/form-judge/joints";
import type { MoveId } from "@/lib/form-judge/moves";

/** Rows of the left joints, the right ones follow them. */
const ROW = { shoulder: 3, elbow: 5, wrist: 7, hip: 9, knee: 11, ankle: 13 } as const;
type Pose = Partial<Record<keyof typeof ROW, [across: number, up: number, front?: number]>>;
const TURN = STEPS / 2 - 1;

/** A rep that goes from `start` to `turn` and back, in trunk lengths. The camera stands in front. */
function rep(start: Pose, turn: Pose): Features {
  const steps = new Float32Array(CHANNELS * STEPS);
  for (let k = 0; k < STEPS; k += 1) {
    const share = 1 - Math.abs(k - TURN) / (k <= TURN ? TURN : STEPS - 1 - TURN);
    for (const joint of Object.keys(ROW) as Array<keyof typeof ROW>) {
      const [a, b] = [start[joint] ?? [0, 0], turn[joint] ?? start[joint] ?? [0, 0]];
      const [x, up, front] = [0, 1, 2].map((i) => (a[i] ?? 0) + ((b[i] ?? 0) - (a[i] ?? 0)) * share);
      [1, -1].forEach((side, s) => {
        [x * side, up, front, x * side, up].forEach((value, channel) => {
          steps[((ROW[joint] + s) * 5 + channel) * STEPS + k] = value;
        });
      });
    }
  }
  return { steps, globals: new Float32Array(GLOBALS) };
}

const LEG = 0.85;
/** Standing with the feet `feet` from the middle, then down until the thighs point `degrees` up from the knees. */
function squat(degrees: number, feet = 0.4) {
  const up = LEG * Math.sin((degrees * Math.PI) / 180);
  const body = (hip: number, back: number): Pose => ({ shoulder: [0.35, hip + 1, back], hip: [0.2, hip, back], knee: [feet, LEG, 0], ankle: [feet, 0, 0] });
  const down = body(LEG + up, LEG * Math.cos((degrees * Math.PI) / 180));
  return rep(body(2 * LEG, 0), down);
}
const said = (move: MoveId, features: Features, view: Parameters<typeof checkJoints>[2] = "front") => checkJoints(move, features, view);

describe("the angles of the joints", () => {
  it("calls a normal squat right, down to level thighs and a little below", () => {
    for (const degrees of [30, 10, 0, -5]) expect(said("squat", squat(degrees)), String(degrees)).toEqual({ wrong: [], word: null });
  });

  it("counts a squat a little too deep and gives it a word", () => {
    for (const degrees of [-14, -16, -20, -23]) expect(said("squat", squat(degrees)), String(degrees)).toEqual({ wrong: [], word: "too_deep" });
  });

  it("refuses a squat all the way down, from every side", () => {
    for (const view of ["front", "diagonal", "side", "behind", "ahead"] as const) expect(said("squat", squat(-35), view).wrong, view).toEqual(["too_deep"]);
  });

  it("tells feet that stand far apart or close together, but not from the side", () => {
    expect(said("squat", squat(10, 0.9)).wrong).toEqual(["feet_wide"]);
    expect(said("squat", squat(10, 0.12)).wrong).toEqual(["feet_narrow"]);
    expect(said("squat", squat(10, 0.9), "side")).toEqual({ wrong: [], word: null });
    expect(jointsHidden("squat", "side")).toEqual(["feet_wide", "feet_narrow"]);
    expect(jointsHidden("squat", "front")).toEqual([]);
  });

  it("gives a word before it refuses", () => {
    const { wrong, word } = said("squat", squat(10, 0.59));
    expect(wrong).toEqual([]);
    expect(word).toBe("feet_wide");
  });

  it("does not count a squat with feet far from shoulder width", () => {
    const width = (share: number) => squat(10, share * 0.35);
    expect(said("squat", width(1)).wrong).toEqual([]);
    expect(said("squat", width(STANCE.widest + 0.05)).wrong).toEqual(["feet_wide"]);
    expect(said("squat", width(STANCE.narrowest - 0.05)).wrong).toEqual(["feet_narrow"]);
  });

  it("wants a side step that is neither too long nor too short", () => {
    const lunge = (step: number) => rep(
      { shoulder: [0.35, 2.7], hip: [0.2, 1.7], knee: [0.2, 0.85], ankle: [0.2, 0] },
      { shoulder: [0.35, 2.1], hip: [0.2, 1.1], knee: [step / 2, 0.6], ankle: [step / 2, 0] },
    );
    expect(said("sidelunge", lunge(1.8))).toEqual({ wrong: [], word: null });
    expect(said("sidelunge", lunge(2.5)).wrong).toEqual(["feet_wide"]);
    expect(said("sidelunge", lunge(1.1)).wrong).toEqual(["feet_narrow"]);
    expect(said("sidelunge", lunge(2.5), "side").wrong).toEqual([]);
  });

  it("measures how far apart the hands of a press are", () => {
    const press = (hands: number) => rep({ shoulder: [0.35, 1], elbow: [hands, 0.7], wrist: [hands, 1.1], hip: [0.2, 0] }, { shoulder: [0.35, 1], elbow: [hands, 1.4], wrist: [hands, 1.8], hip: [0.2, 0] });
    expect(said("press", press(0.6))).toEqual({ wrong: [], word: null });
    expect(said("press", press(1.1)).wrong).toEqual(["hands_wide"]);
  });

  it("says nothing about movements without limits", () => {
    expect(said("deadlift", squat(-35))).toEqual({ wrong: [], word: null });
  });
});
