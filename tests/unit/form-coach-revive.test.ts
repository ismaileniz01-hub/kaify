import { describe, expect, it, vi } from "vitest";
import type { Known } from "@/lib/form-coach/focus";
import type { Reading } from "@/lib/form-coach/pose-reader";
import { keepAlive, type PoseSource } from "@/lib/form-coach/pose-source";

const me: Known = { looks: [[200, 30, 30]], centre: { x: 0.5, y: 0.5 }, perMetre: 0.3 };
const reading: Reading = { frame: null, spotlight: null, people: 1, fits: true, pace: null, known: me, isSure: true };
const picture = {} as HTMLCanvasElement;

/** A model that breaks off after so many pictures. */
function model(lives: number) {
  let left = lives;
  const source = {
    size: "full",
    read: vi.fn(async () => {
      if (left <= 0) throw new Error("broken off");
      left -= 1;
      return reading;
    }),
    lock: vi.fn(), confirm: vi.fn(), pick: vi.fn(), doubt: vi.fn(), reset: vi.fn(), close: vi.fn(),
  } satisfies PoseSource;
  return source;
}

describe("a model that breaks off during a set", () => {
  it("is started again and goes on with the same person", async () => {
    const [first, second] = [model(1), model(9)];
    const source = keepAlive(first, async () => second);
    source.reset([0, 180, 180, 0, 90, 90]);
    source.lock();
    await source.read(picture, 0);
    expect(await source.read(picture, 50)).toEqual(reading);
    expect(first.close).toHaveBeenCalledOnce();
    expect(second.reset).toHaveBeenCalledWith([0, 180, 180, 0, 90, 90], me);
    expect(second.lock).toHaveBeenCalledOnce();
  });

  it("gives up when it breaks off again and again", async () => {
    const load = vi.fn(async () => model(0));
    await expect(keepAlive(model(0), load).read(picture, 0)).rejects.toThrow("broken off");
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("does not come back after the set was closed", async () => {
    const second = model(9);
    let arrive = () => {};
    const source = keepAlive(model(0), () => new Promise((done) => { arrive = () => done(second); }));
    const asked = source.read(picture, 0);
    await new Promise((done) => setTimeout(done, 5));
    source.close();
    arrive();
    await expect(asked).rejects.toThrow();
    expect(second.close).toHaveBeenCalledOnce();
  });
});
