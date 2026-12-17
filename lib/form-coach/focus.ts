/**
 * Keeps the form check on one person. A gym is full of others: they stand behind, train next to the person
 * or walk through the picture. At first everybody is looked at and the person who uses the phone is chosen.
 * From then on the model only sees the surroundings of this person, and somebody who steps in front is ignored
 * until the person is visible again.
 */

import type { StartPose } from "./start-poses";
import type { Turn } from "./upright";

/** 0-1 from the top left of the picture. */
export type Spot = { x: number; y: number };
export type Box = { left: number; top: number; right: number; bottom: number };
type Seen = Spot & { z: number; visibility?: number };
export type Person = { points: Seen[]; world: Seen[] };
/** Mean colour of the chest, to tell people apart. */
export type Look = readonly [number, number, number];

const [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP] = [11, 12, 23, 24];
const TRUNK = [[11, 12], [11, 23], [12, 24], [23, 24]] as const;
const OUTER = [0, 7, 8, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28, 31, 32];
const SURE = 0.5;

/** Somebody else must be this much better to replace the person chosen so far. */
const CLEARLY_BETTER = 1.35;
/** Everything within this many metres of the body stays visible: bars, machines, the next movement. */
const ROOM_M = 0.42;
/** The places of the last seconds stay visible, so the way back up from a squat is never cut off. */
const REMEMBER_MS = 4_000;
/** A body does not change its size in the picture faster than this from one picture to the next. */
const SIZE_CHANGE = 1.3;
/** Metres the hips can move between two pictures, plus metres per second. */
const STEP_M = 0.18;
const SPEED_M = 3.2;
/** Metres from the last sure place within which the person is expected after being hidden. */
const BACK_WITHIN_M = 0.55;
/** If someone stays where the person was for this long and looks the same, it is the person. */
const ACCEPT_MS = 900;
/** Nobody in the visible part for this long: look at the whole picture again. */
const SEARCH_MS = 1_200;
/** At most this many people are compared. */
const MOST_PEOPLE = 4;
/** Places of others stay covered this long after the choice, until the model holds on to the right person. */
const COVER_MS = 4_000;
/** The model holds on to whoever it follows. While somebody is in the way it starts anew this often. */
const LET_GO_MS = 400;
/** The middle of the picture, where the person who placed the phone usually is. */
const MIDDLE: Box = { left: 0.22, top: 0, right: 0.78, bottom: 1 };
/** Colours further apart than this belong to different clothes. */
const OTHER_LOOK = 0.2;

/** Someone else is suspected from these on, and then the clothes decide. */
const ODD_SIZE = 1.13;
const ODD_STEP_M = 0.09;
const ODD_SLIDE_M = 0.2;
const IN_PLACE_M = 0.12;
/** Whoever stays in the person's place this long is the person. */
const STAYS_MS = 300;
/** This near to the last sure place and of the same size, it is the person, whatever the colours say. */
const SAME_PLACE_M = 0.2;
const SAME_SIZE = 1.2;
const NEW_LOOK = 0.06;
const MOST_LOOKS = 12;
/** Whoever steps in front is followed for a moment before it is noticed; that much is taken back. */
const UNDO_MS = 700;
/** Hips that moved this many metres sideways within a moment belong to somebody else. */
const FAR_SLIDE_M = 0.6;
/** Right after somebody passed, the two are often mixed up: the hips are still this far beside their usual place. */
const MIXED_M = 0.2;
const MIXED_MS = 1_200;
/** The first pictures after the choice only correct it. */
const SETTLE_MS = 700;
/** From here on somebody found instead of the person is somebody else and can be covered. */
const BESIDE_M = 0.3;
/** Two finds that share this much of their boxes are one person. */
const SAME_BODY = 0.3;
/** So are two whose hips are this close and of which one lies mostly inside the other. */
const SAME_HIPS_M = 0.5;
const INSIDE = 0.5;
/** A second reading of the same body replaces the first one when it fits the exercise this much better. */
const CLEARLY_FITTER = 0.2;
/** Degrees from the start of the exercise at which somebody no longer looks like doing it. */
const FAR_POSE = 50;
const POSE_WEIGHT = [0.55, 0.3, 0.15];

/** Before the set begins, everybody is compared again this often. */
const LOOK_AROUND_MS = 4_000;
/** Somebody who does not stand, sit or lie as the exercise begins is probably somebody else. */
const FITS = 0.5;
const FIT_FOR = 3;
const SETTLED_FOR = 12;
const DOUBT_AROUND_MS = 1_200;
/** After this long even that person is believed. */
const BELIEVE_MS = 10_000;
/** Somebody clearly nearer is in the middle of a movement: wait this long whether they begin the exercise. */
const UNSURE_MS = 4_000;
const NEARER = 1.2;
/** Whoever was followed and did nothing is chosen again only if nobody else is about as likely. */
const IDLE_WORTH = 0.6;

type Body = { box: Box; /** Head and trunk: without them the model does not find a person. */ core: Box; centre: Spot; perMetre: number };
type Candidate = { person: Person; body: Body; look: Look | null; turn: Turn };
type LookAt = (person: Person) => Look | null;
/** What the model gets to see next. */
export type View = {
  /** Show nothing first, so that the model lets go of whoever it followed. */
  letGo: boolean;
  only: Box | null;
  /** Places of other people. */
  covered: Box[];
  /** Shown even where it is covered. */
  keep: Box | null;
  /** Wanted while searching; otherwise the picture is turned as before. */
  turn: Turn | null;
};
type Past = Body & { t: number };

const middle = (a: Spot, b: Spot): Spot => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });

const around = (list: Spot[]): Box => ({
  left: Math.min(...list.map(({ x }) => x)),
  top: Math.min(...list.map(({ y }) => y)),
  right: Math.max(...list.map(({ x }) => x)),
  bottom: Math.max(...list.map(({ y }) => y)),
});

/** Where a person is and how large one metre of them is, in picture heights. */
function bodyOf({ points, world }: Person, aspect: number): Body | null {
  const far = (a: Spot, b: Spot, wide: number) => Math.hypot((a.x - b.x) * wide, a.y - b.y);
  const inPicture = TRUNK.reduce((sum, [a, b]) => sum + far(points[a], points[b], aspect), 0);
  const inMetres = TRUNK.reduce((sum, [a, b]) => sum + far(world[a], world[b], 1), 0);
  if (inMetres < 0.1 || inPicture < 0.02) return null;
  const sure = OUTER.map((i) => points[i]).filter((point) => (point.visibility ?? 1) >= SURE);
  const list = sure.length >= 4 ? sure : [LEFT_SHOULDER, RIGHT_SHOULDER, LEFT_HIP, RIGHT_HIP].map((i) => points[i]);
  return {
    box: around(list),
    core: around([0, 7, 8, 11, 12, 23, 24].map((i) => points[i])),
    centre: middle(points[LEFT_HIP], points[RIGHT_HIP]),
    perMetre: inPicture / inMetres,
  };
}

/** What two boxes have in common, as a share of both together and of the smaller one. */
function overlap(a: Box, b: Box): { ofBoth: number; ofSmaller: number } {
  const size = (box: Box) => Math.max(0, box.right - box.left) * Math.max(0, box.bottom - box.top);
  const both = size({
    left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom),
  });
  return { ofBoth: both / (size(a) + size(b) - both || 1), ofSmaller: both / (Math.min(size(a), size(b)) || 1) };
}

const clamp = (value: number) => Math.min(1, Math.max(0, value));
const widen = (box: Box, by: number, aspect: number): Box => ({
  left: clamp(box.left - by / aspect),
  top: clamp(box.top - by),
  right: clamp(box.right + by / aspect),
  bottom: clamp(box.bottom + by),
});

/** How likely this is the person in front of the phone: near, in the middle, and completely in the picture. */
function worth({ points }: Person, { perMetre, centre }: Body): number {
  const whole = OUTER.filter((i) => points[i].x > 0 && points[i].x < 1 && points[i].y > 0 && points[i].y < 1).length / OUTER.length;
  return perMetre * (1 - 0.7 * Math.min(1, Math.abs(centre.x - 0.5) * 2) ** 1.5) * whole ** 2;
}

function angle(a: Seen, b: Seen, c: Seen): number {
  const [u, w] = [[a.x - b.x, a.y - b.y, a.z - b.z], [c.x - b.x, c.y - b.y, c.z - b.z]];
  const size = Math.hypot(...u) * Math.hypot(...w) || 1;
  return (Math.acos(Math.min(1, Math.max(-1, (u[0] * w[0] + u[1] * w[1] + u[2] * w[2]) / size))) * 180) / Math.PI;
}

/** 1 when somebody stands, sits or lies as the exercise begins, down to 0.25 when not at all. */
export function poseFit({ world }: Person, start: StartPose | null): number {
  if (!start) return 1;
  const half = (a: Seen, b: Seen) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2 });
  const [shoulders, hips] = [half(world[11], world[12]), half(world[23], world[24])];
  const tilt = (Math.atan2(Math.hypot(shoulders.x - hips.x, shoulders.z - hips.z), hips.y - shoulders.y) * 180) / Math.PI;
  const both = (a: number, b: number, c: number) => (angle(world[a], world[b], world[c]) + angle(world[a + 1], world[b + 1], world[c + 1])) / 2;
  const off = [tilt - start[0], both(11, 23, 25) - start[1], both(23, 25, 27) - start[2]];
  // The trunk is seen best; knees behind a machine are mostly guessed.
  const mean = off.reduce((sum, value, i) => sum + Math.abs(value) * POSE_WEIGHT[i], 0);
  return Math.max(0.15, 1 - (mean / FAR_POSE) ** 1.5);
}

export function lookDistance(a: Look, b: Look): number {
  // Light changes while people move, so the colour counts more than the brightness.
  const tone = ([r, g, b2]: Look) => { const sum = r + g + b2 + 30; return [r / sum, g / sum, b2 / sum]; };
  const [p, q] = [tone(a), tone(b)];
  const light = Math.abs(a[0] + a[1] + a[2] - b[0] - b[1] - b[2]) / 765;
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 2 + light * 0.6;
}

export type Focus = ReturnType<typeof createFocus>;

export function createFocus() {
  let chosen: Body | null = null;
  /** The set is running: nobody else can become the chosen person. */
  let isLocked = false;
  let isAway = false;
  let trail: Past[] = [];
  let start: StartPose | null = null;
  /** In lying exercises people are also looked for with the picture turned. */
  let isLying = false;
  let chosenAt = 0;
  let seenAt = -Infinity;
  /** An arm or a weight in front of the chest changes its colour, so several are remembered. */
  let looks: Look[] = [];
  let rival: { since: number; centre: Spot } | null = null;
  /** Where the person is who said "this is me". Nobody else is chosen instead. */
  let picked: Spot | null = null;
  /** One person is found at a time and then covered, so the next one shows up. Null: the chosen one is followed. */
  let search: { found: Candidate[]; step: number; isCovered: boolean } | null = { found: [], step: 0, isCovered: false };
  let covered: Box[] = [];
  let coveredAt = 0;
  let mustLetGo = true;
  let letGoAt = -Infinity;
  let people = 0;
  let firstAt: number | null = null;
  let fits = true;
  /** Pictures in which the chosen person stood, sat or lay as the exercise begins. */
  let fitFor = 0;
  let isUnsure = false;
  let idleAt: Spot | null = null;

  const metres = (a: Spot, b: Spot, aspect: number, perMetre: number) => Math.hypot((a.x - b.x) * aspect, a.y - b.y) / perMetre;
  const steps = (): Array<{ only: Box | null; turn: Turn }> => [
    { only: MIDDLE, turn: 0 },
    { only: null, turn: 0 },
    ...(isLying ? ([1, -1] as const).map((turn) => ({ only: null, turn })) : []),
  ];

  const isUnfit = ({ person }: Candidate) => poseFit(person, start) < FITS;
  /**
   * In the turned picture whoever does not lie is first left uncovered: it may be a wrong reading of the person,
   * who would then be covered too.
   */
  const isBare = () => search !== null && !search.isCovered && steps()[search.step].turn !== 0 && search.found.some(isUnfit);

  function region(aspect: number): Box | null {
    if (!chosen || trail.length === 0 || (search && isLocked)) return null;
    const all = trail.map(({ box }) => box);
    const whole = {
      left: Math.min(...all.map(({ left }) => left)),
      top: Math.min(...all.map(({ top }) => top)),
      right: Math.max(...all.map(({ right }) => right)),
      bottom: Math.max(...all.map(({ bottom }) => bottom)),
    };
    return widen(whole, ROOM_M * chosen.perMetre, aspect);
  }

  /** How different these clothes are from all that was seen of the person. */
  const unlike = (now: Look | null): number =>
    now === null || looks.length === 0 ? (now === null ? 0 : Infinity) : Math.min(...looks.map((one) => lookDistance(now, one)));

  function take(body: Body, t: number, seenLook: Look | null) {
    chosen = body;
    if (picked) picked = body.centre;
    seenAt = t;
    rival = null;
    isAway = false;
    trail = [...trail.filter((old) => t - old.t < REMEMBER_MS), { ...body, t }];
    if (seenLook && unlike(seenLook) > NEW_LOOK) looks = [...looks, seenLook].slice(-MOST_LOOKS);
  }

  function beginSearch(found: Candidate[] = []) {
    search = { found, step: 0, isCovered: false };
    covered = [];
    mustLetGo = true;
  }

  /** Everybody was found: who of them is the person? */
  function decide(found: Candidate[], aspect: number, t: number): Candidate | null {
    let best: Candidate | null = null;
    let most = 0;
    for (const candidate of found) {
      const { body, person } = candidate;
      const place = chosen ? metres(body.centre, chosen.centre, aspect, chosen.perMetre) : Infinity;
      let value: number;
      if (isLocked && chosen) {
        const size = Math.max(body.perMetre / chosen.perMetre, chosen.perMetre / body.perMetre);
        const other = unlike(candidate.look);
        if (size > SIZE_CHANGE || other > OTHER_LOOK) continue;
        value = 1 / (0.2 + place + other * 3);
      } else if (picked) {
        value = 1 / (0.05 + Math.hypot((body.centre.x - picked.x) * aspect, body.centre.y - picked.y));
      } else {
        const wasIdle = idleAt !== null && metres(body.centre, idleAt, aspect, body.perMetre) < BACK_WITHIN_M;
        const usual = place < BACK_WITHIN_M && !isUnsure ? CLEARLY_BETTER : 1;
        // Who is in the middle of the first rep fits half: that must not speak for somebody who only stands there.
        value = worth(person, body) * Math.min(1, poseFit(person, start) / FITS) * usual * (wasIdle ? IDLE_WORTH : 1);
      }
      if (value > most) [best, most] = [candidate, value];
    }
    if (!best) return null;
    const chosenWorth = worth(best.person, best.body);
    isUnsure = !picked && found.some((one) => one !== best && isUnfit(one) && worth(one.person, one.body) > chosenWorth * NEARER);
    if (!isLocked && (!chosen || metres(best.body.centre, chosen.centre, aspect, chosen.perMetre) >= BACK_WITHIN_M)) {
      trail = [];
      looks = [];
      fitFor = 0;
    }
    take(best.body, t, best.look);
    const { core } = best.body;
    covered = found.filter((one) => one !== best).map(({ body }) => widen(body.core, 0.04, aspect)).filter((box) => box.left !== core.left);
    chosenAt = coveredAt = t;
    mustLetGo = true;
    search = null;
    return best;
  }

  /** Is this body the chosen person, judged by place, size and clothes? */
  function isChosen(person: Person, body: Body, aspect: number, t: number, lookAt: (person: Person) => Look | null): boolean {
    const before = chosen!;
    // Once they stood ready they no longer walk about: whoever does is somebody else.
    const isSettled = isLocked || fitFor >= SETTLED_FOR;
    const gone = t - seenAt;
    const usual = isSettled ? trail.map(({ perMetre }) => perMetre).sort((a, b) => a - b)[Math.floor(trail.length / 2)] : before.perMetre;
    const size = Math.max(body.perMetre / usual, usual / body.perMetre);
    const moved = metres(body.centre, before.centre, aspect, before.perMetre);
    const isOtherLook = () => unlike(lookAt(person)) > OTHER_LOOK;
    if (!isAway && gone < 400) {
      const old = trail.find((past) => t - past.t < UNDO_MS) ?? before;
      const slid = isSettled ? (Math.abs(body.centre.x - old.centre.x) * aspect) / before.perMetre : 0;
      // The first find is rough, above all when the edge of the view cut through the body.
      if (t - chosenAt < SETTLE_MS && moved < 2 * STEP_M && size < 2 * SIZE_CHANGE - 1) {
        trail = [];
        return true;
      }
      const isOdd = size > ODD_SIZE || moved > ODD_STEP_M || slid > ODD_SLIDE_M;
      const isImpossible = size > 2 * SIZE_CHANGE - 1 || slid > FAR_SLIDE_M || moved > STEP_M + (SPEED_M * gone) / 1000;
      // Nobody passes by without moving sideways. Size and colour are hard to tell when somebody lies or bends over.
      const isInPlace = moved < ODD_STEP_M && slid < IN_PLACE_M && size < 2 * SIZE_CHANGE - 1;
      if (isInPlace || (!isImpossible && (!isOdd || !isOtherLook()))) return true;
      // What was followed in the last moments may already have been somebody else.
      isAway = true;
      const sure = trail.filter((past) => t - past.t >= UNDO_MS);
      if (isSettled && sure.length > 0) {
        trail = sure;
        chosen = sure.at(-1)!;
      }
      rival = null;
      return false;
    }
    const place = metres(body.centre, chosen!.centre, aspect, chosen!.perMetre);
    if (isSettled && gone < MIXED_MS) {
      const usualPlaces = trail.map(({ centre }) => centre.x);
      const beside = Math.max(Math.min(...usualPlaces) - body.centre.x, body.centre.x - Math.max(...usualPlaces));
      if ((beside * aspect) / usual > MIXED_M) return false;
    }
    if (place < SAME_PLACE_M && size < SAME_SIZE) return true;
    if (place < BACK_WITHIN_M && size < SIZE_CHANGE && !isOtherLook()) return true;
    if (!rival || metres(body.centre, rival.centre, aspect, before.perMetre) > IN_PLACE_M) rival = { since: t, centre: body.centre };
    const stayed = t - rival.since;
    if (stayed >= STAYS_MS && place < SAME_PLACE_M && size < 2 * SIZE_CHANGE - 1) return true;
    // The person moved on to another place, or the light changed.
    if (stayed > ACCEPT_MS && size < SIZE_CHANGE && !isOtherLook()) return true;
    return false;
  }

  return {
    /** The surroundings of the chosen person, or null while there is none. `aspect` is picture width / height. */
    region,
    people: () => people,
    /** Does the chosen person look like beginning this exercise? */
    fits: () => fits,
    /** What the model should see in the picture at `t`. */
    next(aspect: number, t: number): View {
      const letGo = mustLetGo || (isAway && t - letGoAt >= LET_GO_MS);
      mustLetGo = false;
      if (letGo) letGoAt = t;
      if (search) {
        const { only, turn } = steps()[search.step];
        const others = isBare() ? search.found.filter((one) => !isUnfit(one)) : search.found;
        return { letGo, only, turn, covered: others.map(({ body }) => widen(body.core, 0.04, aspect)), keep: null };
      }
      if (t - coveredAt > COVER_MS) covered = [];
      // Alone, the whole picture helps the model more than it disturbs.
      return { letGo, only: people > 1 || covered.length > 0 ? region(aspect) : null, turn: null, covered, keep: chosen && covered.length ? widen(chosen.box, 0.08, aspect) : null };
    },
    /** Tell it who was found in that view. True: this is the chosen person. Otherwise `turn` says how to hold the picture next. */
    judge(person: Person | null, aspect: number, t: number, lookAt: LookAt): { isChosen: boolean; turn: Turn | null } {
      const nobody = { isChosen: false, turn: null };
      const body = person && bodyOf(person, aspect);
      if (search) {
        const { turn } = steps()[search.step];
        // With the head covered the model sometimes imagines a second body in the rest of the first one.
        const same = body
          ? search.found.findIndex((one) => {
              const { ofBoth, ofSmaller } = overlap(one.body.box, body.box);
              const apart = metres(one.body.centre, body.centre, aspect, Math.max(one.body.perMetre, body.perMetre));
              return ofBoth >= SAME_BODY || (ofSmaller >= INSIDE && apart <= SAME_HIPS_M);
            })
          : -1;
        mustLetGo = true;
        if (person && body && same < 0) {
          search.found.push({ person, body, look: lookAt(person), turn });
        } else if (person && body && poseFit(person, start) > poseFit(search.found[same].person, start) + CLEARLY_FITTER) {
          // The same body, read better with the picture turned.
          search.found[same] = { person, body, look: lookAt(person), turn };
        } else if (isBare()) {
          search.isCovered = true;
        } else {
          search.step += 1;
          search.isCovered = false;
        }
        if (search.step < steps().length && search.found.length < MOST_PEOPLE) return nobody;
        people = search.found.length;
        const best = decide(search.found, aspect, t);
        if (best) return { isChosen: false, turn: best.turn };
        if (!isLocked) chosen = null;
        beginSearch();
        return nobody;
      }
      if (person && body && isChosen(person, body, aspect, t, lookAt)) {
        take(body, t, Math.floor(t / 500) !== Math.floor(seenAt / 500) ? lookAt(person) : null);
        // Not ready yet: look around once in a while, the choice may have been wrong.
        firstAt ??= t;
        const waited = t - firstAt;
        if (poseFit(person, start) >= FITS) fitFor += 1;
        fits = isLocked || waited > BELIEVE_MS || (fitFor >= FIT_FOR && (!isUnsure || waited > UNSURE_MS));
        if (!isLocked && !picked && t - chosenAt > (fits ? LOOK_AROUND_MS : DOUBT_AROUND_MS)) beginSearch([{ person, body, look: null, turn: 0 }]);
        return { isChosen: true, turn: null };
      }
      if (body && chosen && metres(body.centre, chosen.centre, aspect, chosen.perMetre) > BESIDE_M) {
        // Whoever was found instead is covered, so that the model finds the person next to them.
        const core = widen(body.core, 0.04, aspect);
        covered = t - coveredAt < LET_GO_MS ? [...covered, core].slice(-3) : [core];
        coveredAt = t;
        mustLetGo = true;
      }
      if (t - seenAt > SEARCH_MS) beginSearch();
      return nobody;
    },
    lock() {
      isLocked = true;
    },
    /** The set runs and the person does nothing: maybe it is somebody else who trains here. */
    doubt() {
      isLocked = false;
      idleAt = chosen?.centre ?? null;
      chosen = null;
      firstAt = null;
      fitFor = 0;
      looks = [];
      trail = [];
      beginSearch();
    },
    /** The person tapped on themselves. */
    pick(spot: Spot) {
      isLocked = false;
      picked = spot;
      // Whoever says so is believed.
      start = null;
      chosen = null;
      looks = [];
      trail = [];
      beginSearch();
    },
    reset(pose: StartPose | null, lying: boolean) {
      start = pose;
      isLying = lying;
      isAway = isLocked = false;
      looks = [];
      chosen = rival = picked = null;
      trail = [];
      seenAt = letGoAt = -Infinity;
      people = 0;
      firstAt = idleAt = null;
      fitFor = 0;
      fits = true;
      isUnsure = false;
      beginSearch();
    },
  };
}
