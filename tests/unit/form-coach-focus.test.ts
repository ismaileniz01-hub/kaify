import { describe, expect, it } from "vitest";
import { createDespiker } from "@/lib/form-coach/despike";
import { createFocus, type Box, type Look, type Person, type Spot } from "@/lib/form-coach/focus";
import { createGlide } from "@/lib/form-coach/glide";
import type { StartPose } from "@/lib/form-coach/start-poses";

const ASPECT = 4 / 3;
const STANDING: StartPose = [0, 180, 180];
type Who = { x: number; size: number; look: Look; isLying?: boolean };
/** Metres from the hip, up is negative as the model says it. */
const JOINTS: Record<number, [number, number]> = {
  0: [0, -0.7], 7: [0.07, -0.7], 11: [0.17, -0.5], 13: [0.2, -0.25], 15: [0.2, 0], 23: [0.1, 0], 25: [0.1, 0.45], 27: [0.1, 0.9], 29: [0.1, 0.95], 31: [0.12, 0.95],
};

/** Somebody who stands (or lies) with the hips at `x`, `size` picture heights per metre. */
function person({ x, size, isLying }: Who): Person {
  const world = Array.from({ length: 33 }, () => ({ x: 0, y: 0, z: 0, visibility: 0.9 }));
  for (const [index, [across, down]] of Object.entries(JOINTS)) {
    const i = Number(index);
    for (const [k, side] of i === 0 ? ([[0, 1]] as const) : ([[0, 1], [1, -1]] as const)) {
      const [a, d] = [across * side, down];
      world[i + k] = { ...world[i + k], x: isLying ? -d : a, y: isLying ? a : d };
    }
  }
  return { world, points: world.map((p) => ({ ...p, x: x + (p.x * size) / ASPECT, y: 0.55 + p.y * size })) };
}

const isIn = ({ x, y }: Spot, box: Box) => x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;

/** A model like the real one: it finds one person only, the largest whose trunk it is shown. */
function film(start: StartPose | null) {
  const focus = createFocus();
  focus.reset(start, false);
  let t = 0;
  return {
    focus,
    /** Shows the people for `ms` and returns who was followed in the last picture. */
    show(people: Who[], ms: number): number | null {
      let followed: number | null = null;
      for (const end = t + ms; t < end; t += 50) {
        const view = focus.next(ASPECT, t);
        const seen = people
          .map((who) => ({ who, body: person(who) }))
          .filter(({ body }) => {
            const chest = { x: (body.points[11].x + body.points[24].x) / 2, y: (body.points[11].y + body.points[24].y) / 2 };
            const isShown = (!view.only || isIn(chest, view.only)) && !view.covered.some((box) => isIn(chest, box));
            return isShown || (view.keep !== null && view.covered.length > 0 && isIn(chest, view.keep));
          })
          .sort((a, b) => b.who.size - a.who.size)[0];
        const { isChosen } = focus.judge(seen?.body ?? null, ASPECT, t, () => seen?.who.look ?? null);
        followed = isChosen && seen ? people.indexOf(seen.who) : null;
      }
      return followed;
    },
  };
}

const ME: Who = { x: 0.5, size: 0.35, look: [200, 30, 30] };
const BEHIND: Who = { x: 0.2, size: 0.22, look: [30, 30, 200] };

describe("following one person", () => {
  it("chooses who is near and in the middle, and tells that others are there", () => {
    const gym = film(STANDING);
    expect(gym.show([BEHIND, ME], 1_500)).toBe(1);
    expect(gym.focus.people()).toBe(2);
    expect(gym.focus.region(ASPECT)).not.toBeNull();
  });

  it("prefers the one who begins the exercise to somebody who stands nearer", () => {
    const gym = film([90, 180, 180]);
    const lying: Who = { x: 0.5, size: 0.3, look: [200, 30, 30], isLying: true };
    expect(gym.show([lying, { x: 0.75, size: 0.36, look: [30, 30, 200] }], 1_500)).toBe(0);
    expect(gym.focus.fits()).toBe(true);
  });

  it("doubts somebody who does not begin the exercise, but not for ever", () => {
    const gym = film([90, 90, 90]);
    gym.show([ME], 2_000);
    expect(gym.focus.fits()).toBe(false);
    gym.show([ME], 10_000);
    expect(gym.focus.fits()).toBe(true);
  });

  it("does not jump to somebody who walks past in front", () => {
    const gym = film(STANDING);
    gym.show([ME], 1_500);
    gym.focus.lock();
    const followed: Array<number | null> = [];
    for (let x = -0.2; x < 1.2; x += 0.06) followed.push(gym.show([ME, { x, size: 0.5, look: [30, 200, 30] }], 50));
    expect(followed).not.toContain(1);
    expect(gym.show([ME], 1_500)).toBe(0);
  });

  it("takes the person who is tapped", () => {
    const gym = film(null);
    expect(gym.show([ME, BEHIND], 1_500)).toBe(0);
    gym.focus.pick({ x: BEHIND.x, y: 0.55 });
    expect(gym.show([ME, BEHIND], 1_500)).toBe(1);
    expect(gym.show([ME, BEHIND], 12_000)).toBe(1);
  });

  it("looks for somebody else when the chosen one does nothing", () => {
    const gym = film(STANDING);
    const other: Who = { x: 0.7, size: 0.3, look: [30, 30, 200] };
    expect(gym.show([ME, other], 1_500)).toBe(0);
    gym.focus.lock();
    gym.focus.doubt();
    expect(gym.show([ME, other], 1_500)).toBe(1);
  });

  it("waits for somebody nearer who is in the middle of a movement", () => {
    const gym = film([90, 180, 180]);
    const lying: Who = { x: 0.8, size: 0.2, look: [30, 30, 200], isLying: true };
    gym.show([ME, lying], 2_500);
    expect(gym.focus.fits()).toBe(false);
  });
});

describe("drawing between two pictures", () => {
  const at = (x: number) => [{ x, y: 0, z: 0, v: 1 }];
  it("glides to the new place instead of jumping", () => {
    const glide = createGlide();
    glide.push(at(0), 0);
    expect(glide.at(0)![0].x).toBe(0);
    glide.at(60);
    glide.push(at(1), 60);
    const way = [70, 86, 102, 118, 134].map((t) => glide.at(t)![0].x);
    for (let i = 1; i < way.length; i += 1) expect(way[i]).toBeGreaterThan(way[i - 1]);
    expect(way[0]).toBeGreaterThan(0);
    expect(way[0]).toBeLessThan(1);
    glide.push(null, 200);
    expect(glide.at(210)).toBeNull();
  });
});

describe("wrong readings", () => {
  it("bridges a jump that comes back and believes one that stays", () => {
    const clean = createDespiker();
    expect([0, 0.1, 0.2].map((p, i) => clean(i * 50, p))).toEqual([0, 0.1, 0.2]);
    expect(clean(150, 0.95)).toBeNull();
    expect(clean(200, 0.3)).toBe(0.3);
    expect(clean(250, 0.95)).toBeNull();
    expect(clean(700, 0.95)).toBeNull();
    expect(clean(1_200, 0.95)).toBe(0.95);
  });
});
