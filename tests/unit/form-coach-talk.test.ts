import { describe, expect, it } from "vitest";
import { createPicker, createTalker, type TalkMoment } from "@/lib/form-coach/talk";

/** One moment every 100 ms; a rep is done at each of the given seconds. */
function listen(repsAt: number[], seconds: number, change: (t: number) => Partial<TalkMoment> = () => ({})) {
  const talker = createTalker();
  const said: Array<[second: number, id: string]> = [];
  for (let t = 0; t <= seconds * 1000; t += 100) {
    const done = repsAt.filter((at) => at * 1000 <= t);
    const last = done.at(-1);
    const repSeconds = last === undefined ? null : last - (done.at(-2) ?? last - 3);
    const id = talker.next({ t, reps: done.length, target: 10, repSeconds, isBusy: false, isHold: false, ...change(t) });
    if (id) said.push([t / 1000, id]);
  }
  return said;
}
const every3 = Array.from({ length: 10 }, (_, i) => 3 * (i + 1));

describe("what the coach says during a set", () => {
  it("is never silent for a whole set and never talks all the time", () => {
    const said = listen(every3, 30);
    expect(said.length).toBeGreaterThanOrEqual(3);
    for (let i = 1; i < said.length; i++) expect(said[i][0] - said[i - 1][0]).toBeGreaterThanOrEqual(9);
  });

  it("leaves the word to corrections", () => {
    expect(listen(every3, 30, () => ({ isBusy: true }))).toEqual([]);
  });

  it("helps when a rep gets hard", () => {
    expect(listen([3, 6, 9, 12, 15, 21], 22).map(([, id]) => id)).toContain("grind");
  });

  it("asks once when the person stops before the end", () => {
    expect(listen([3, 6], 40).filter(([, id]) => id === "idle")).toHaveLength(1);
  });

  it("keeps company while a position is held", () => {
    const said = listen([], 45, () => ({ isHold: true })).map(([, id]) => id);
    expect(said.slice(0, 3)).toEqual(["hold", "posture", "hold"]);
  });

  it("does not say the same line twice in a row", () => {
    const pick = createPicker();
    const lines = Array.from({ length: 40 }, () => pick("good", ["a", "b", "c"]));
    expect(lines.every((line, i) => line !== lines[i - 1])).toBe(true);
    expect(pick("good", [])).toBeNull();
  });
});
