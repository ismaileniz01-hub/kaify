import type { PoseLandmarker } from "@mediapipe/tasks-vision";
import { createFocus, type Box, type Known, type Look, type Person, type Spot } from "./focus";
import { toFrame, type Frame } from "./frame";
import { readOutline } from "./outline";
import type { StartPose } from "./start-poses";
import { createTurner, drawTurned, turnBack, turnBackInSpace } from "./upright";

/** 6, 9 and 31 MB. The larger the model, the steadier its points, above all on knees and feet. */
export type ModelSize = "lite" | "full" | "heavy";

/** The largest model, the smallest one, or what suits the device. */
export type ModelWish = "exact" | "light" | null;

export type PoseReader = {
  /** The model in use. It can be smaller than the one asked for. */
  size: ModelSize;
  /** Body points of the chosen person in the picture, or null. */
  read(picture: Picture, t: number): Frame | null;
  /** The surroundings of the chosen person (0-1 from the top left), null while everybody is looked at. */
  spotlight(): Box | null;
  /** How many people the last look at the whole picture found. */
  people(): number;
  /** Does the chosen person look like beginning this exercise? */
  fits(): boolean;
  /** From now on nobody else can be chosen. */
  lock(): void;
  /** The person tapped on themselves. */
  pick(spot: Spot, isRunning: boolean): void;
  /** A rep was counted: this is the person. */
  confirm(): void;
  /** Who is followed, once that is sure. */
  known(): Known | null;
  /** Only this person is followed from now on. */
  isSure(): boolean;
  /** Nothing is counted although others are there: look again who trains here. */
  doubt(): void;
  /** A new set begins. `known`: who did the sets before it. */
  reset(start: StartPose | null, known?: Known | null): void;
  /** Typical milliseconds per picture, or null before enough pictures were read. */
  pace(): number | null;
  close(): void;
};
export type Picture = HTMLVideoElement | HTMLCanvasElement | ImageBitmap;

/** What one picture told. */
export type Reading = {
  frame: Frame | null;
  spotlight: Box | null;
  people: number;
  fits: boolean;
  pace: number | null;
  known: Known | null;
  isSure: boolean;
};

export const readWith = (reader: PoseReader, picture: Picture, t: number): Reading => ({
  frame: reader.read(picture, t), spotlight: reader.spotlight(), people: reader.people(), fits: reader.fits(),
  pace: reader.pace(), known: reader.known(), isSure: reader.isSure(),
});

/** What an exercise needs besides the body points. Both cost time, so they are off unless needed. */
export type PoseNeeds = {
  /** The edge of the back. */
  outline: boolean;
  /** The person lies on a bench. */
  lying: boolean;
};

const PACE_OF = 30;
/** The model looks at 256 x 256 pixels around the person; more than this only costs time. */
export const LONGEST = 640;
/** A back changes slowly. Reading its edge costs more than the body points do. */
const OUTLINE_MS = 90;
/** An outline older than this is not used any more. */
const OUTLINE_OLD_MS = 250;
const NOTHING = { only: { left: 0, top: 0, right: 0, bottom: 0 }, covered: [], keep: null };
/** Small enough to read its colours in no time. */
const LOOK_WIDTH = 64;
/** Legs behind a machine have the colour of the machine. */
const LEGS_SEEN = 0.8;

export const sizeOf = (picture: Picture): [number, number] =>
  "videoWidth" in picture ? [picture.videoWidth, picture.videoHeight] : [picture.width, picture.height];

/** A canvas that is never shown. A worker has no document to make one with. */
export type Sheet = HTMLCanvasElement | OffscreenCanvas;
export const makeSheet = (): Sheet => (typeof document === "undefined" ? new OffscreenCanvas(1, 1) : document.createElement("canvas"));
/** Both kinds draw alike, but their types do not fit together. */
const pencil = (sheet: Sheet, options?: CanvasRenderingContext2DSettings) =>
  sheet.getContext("2d", options) as CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D | null;

/** Reads the mean colours of somebody's clothes from a tiny copy of the picture. */
function createLookReader() {
  const canvas = makeSheet();
  canvas.width = LOOK_WIDTH;
  const context = pencil(canvas, { willReadFrequently: true });
  return (picture: Picture, aspect: number) => {
    let isDrawn = false;
    return ({ points }: Person): Look | null => {
      if (!context) return null;
      if (!isDrawn) {
        canvas.height = Math.round(LOOK_WIDTH / aspect);
        context.drawImage(picture, 0, 0, canvas.width, canvas.height);
        isDrawn = true;
      }
      const colourAt = (spots: Spot[]): number[] | null => {
        const sum = [0, 0, 0];
        for (const spot of spots) {
          const [x, y] = [Math.floor(spot.x * canvas.width), Math.floor(spot.y * canvas.height)];
          if (x < 0 || y < 0 || x >= canvas.width || y >= canvas.height) return null;
          const { data } = context.getImageData(x, y, 1, 1);
          for (let i = 0; i < 3; i++) sum[i] += data[i] / spots.length;
        }
        return sum;
      };
      const between = (a: Spot, b: Spot, share: number): Spot => ({ x: a.x + (b.x - a.x) * share, y: a.y + (b.y - a.y) * share });
      const trunk = [11, 12, 23, 24].map((i) => points[i]);
      const centre = { x: trunk.reduce((s, p) => s + p.x, 0) / 4, y: trunk.reduce((s, p) => s + p.y, 0) / 4 };
      // Places between the middle of the chest and its corners: clothes, not the wall behind them.
      const chest = colourAt([centre, ...trunk.map((p) => between(p, centre, 0.5))]);
      if (!chest) return null;
      const areLegsSeen = [23, 24, 25, 26].every((i) => (points[i].visibility ?? 1) >= LEGS_SEEN);
      const legs = areLegsSeen
        ? colourAt([[23, 25], [24, 26]].flatMap(([hip, knee]) => [0.3, 0.55].map((share) => between(points[hip], points[knee], share))))
        : null;
      return legs ? [...chest, ...legs] : chest;
    };
  };
}

/** Turns pictures into the body points of one person. Nothing is kept of a picture. */
export function createPoseReader(landmarker: PoseLandmarker, size: ModelSize, needs: PoseNeeds, isAlive = () => true): PoseReader {
  const canvas = makeSheet();
  const lookIn = createLookReader();
  const focus = createFocus();
  focus.reset(null, needs.lying);
  let turner = needs.lying ? createTurner() : null;
  let outline: Frame["outline"] = null;
  let outlineAt = -Infinity;
  let last = 0;
  let took: number[] = [];
  let aspect = 4 / 3;

  return {
    size,
    read(picture, t) {
      if (!isAlive()) throw new Error("the graphics chip was taken away");
      // The model refuses a time that does not move forward.
      last = Math.max(last + 1, t);
      const [width, height] = sizeOf(picture);
      aspect = width / height;
      const begun = performance.now();
      const view = focus.next(aspect, t);
      const turn = view.turn ?? turner?.turn() ?? 0;
      if (view.letGo) {
        drawTurned(canvas, picture, width, height, turn, LONGEST, NOTHING);
        landmarker.detectForVideo(canvas, last).close();
        last += 1;
      }
      drawTurned(canvas, picture, width, height, turn, LONGEST, view);
      const { landmarks, worldLandmarks, segmentationMasks } = landmarker.detectForVideo(canvas, last);
      const points = landmarks[0] ?? null;
      const person: Person | null = points && {
        points: points.map((point) => turnBack(point, turn)),
        world: worldLandmarks[0].map((point) => turnBackInSpace(point, turn)),
      };
      const { isChosen, turn: wanted } = focus.judge(person, aspect, t, lookIn(picture, aspect));
      const mask = segmentationMasks?.[0];
      if (isChosen && mask && t - outlineAt >= OUTLINE_MS) {
        const body = { data: mask.getAsFloat32Array(), width: mask.width, height: mask.height, from: 0.5 };
        const [left, right] = [0, 1].map((side) =>
          readOutline(body, points[23 + side], points[11 + side], canvas.width / canvas.height),
        );
        outline = { left, right };
        outlineAt = t;
      }
      segmentationMasks?.forEach((used) => used.close());
      if (!isChosen || t - outlineAt > OUTLINE_OLD_MS) outline = null;
      if (wanted !== null) turner?.set(wanted);
      // Somebody else in the way says nothing about how the picture should be held.
      else if (view.turn === null && (isChosen || !points)) turner?.found(points, canvas.width / canvas.height, t);
      if (!view.letGo) took = [...took.slice(1 - PACE_OF), performance.now() - begun];
      return isChosen && person ? toFrame(t, person.points, person.world, aspect, outline) : null;
    },
    spotlight: () => focus.region(aspect),
    people: focus.people,
    fits: focus.fits,
    lock: focus.lock,
    pick: focus.pick,
    confirm: focus.confirm,
    known: focus.known,
    isSure: focus.isSure,
    doubt: focus.doubt,
    reset(start, known = null) {
      focus.reset(start, needs.lying, known);
      turner = needs.lying ? createTurner() : null;
    },
    pace: () => (took.length < PACE_OF ? null : [...took].sort((a, b) => a - b)[PACE_OF / 2]),
    close: () => landmarker.close(),
  };
}
