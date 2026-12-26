import { loadPoseReader } from "./pose";
import {
  LONGEST, readWith, sizeOf, type ModelSize, type ModelWish, type PoseNeeds, type PoseReader, type Reading,
} from "./pose-reader";
import type { Known } from "./focus";
import type { Answer, Order } from "./pose.worker";
import type { StartPose } from "./start-poses";

/** Reads pictures beside the page, or on the page where a browser cannot do it elsewhere. */
export type PoseSource = Pick<PoseReader, "lock" | "confirm" | "pick" | "doubt" | "reset" | "close"> & {
  size: ModelSize;
  /** One picture at a time: ask again only after the answer. */
  read(video: HTMLVideoElement | HTMLCanvasElement, t: number): Promise<Reading>;
};

const canWork = () =>
  typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function";

function askWorker(wish: ModelWish, needs: PoseNeeds): Promise<PoseSource> {
  const worker = new Worker(new URL("./pose.worker.ts", import.meta.url));
  const send = (order: Order, moved: Transferable[] = []) => worker.postMessage(order, moved);
  let waiting: { done: (answer: Exclude<Answer, { is: "failed" }>) => void; failed: (error: Error) => void } | null = null;
  const fail = (why: string) => {
    waiting?.failed(new Error(why));
    waiting = null;
  };
  worker.onerror = (event) => fail(event.message);
  worker.onmessage = ({ data }: MessageEvent<Answer>) => {
    if (data.is === "failed") return fail(data.why);
    const { done } = waiting ?? {};
    waiting = null;
    done?.(data);
  };
  type Told = Exclude<Answer, { is: "failed" }>;
  let before: Promise<unknown> = Promise.resolve();
  // A set can end in the middle of a picture; the next question waits for that answer.
  const ask = (order: Order, moved?: Transferable[]): Promise<Told> => {
    const told = before.then(() => new Promise<Told>((done, failed) => {
      waiting = { done, failed };
      send(order, moved);
    }));
    before = told.catch(() => undefined);
    return told;
  };

  return ask({ do: "load", wish, needs }).then(
    (loaded) => ({
      size: loaded.is === "loaded" ? loaded.size : "full",
      async read(video, t) {
        const [width, height] = sizeOf(video);
        const scale = Math.min(1, LONGEST / Math.max(width, height));
        const picture = await createImageBitmap(video, {
          resizeWidth: Math.round(width * scale), resizeHeight: Math.round(height * scale), resizeQuality: "low",
        });
        const answer = await ask({ do: "read", picture, t }, [picture]);
        if (answer.is !== "read") throw new Error("unexpected answer");
        return answer.reading;
      },
      lock: () => send({ do: "lock" }),
      doubt: () => send({ do: "doubt" }),
      confirm: () => send({ do: "confirm" }),
      pick: (spot, isRunning) => send({ do: "pick", spot, isRunning }),
      reset: (start, known = null) => send({ do: "reset", start, known }),
      close: () => {
        worker.terminate();
        fail("closed");
      },
    }),
    (error) => {
      worker.terminate();
      throw error;
    },
  );
}

async function onPage(wish: ModelWish, needs: PoseNeeds): Promise<PoseSource> {
  const reader = await loadPoseReader(wish, needs);
  return { ...reader, read: async (video, t) => readWith(reader, video, t) };
}

/** So often a model that broke off is started again within one set. */
const MOST_REVIVALS = 3;

/** Starts the model anew when it breaks off in the middle of a set, and goes on with the same person. */
export function keepAlive(first: PoseSource, load: (picture: HTMLVideoElement | HTMLCanvasElement) => Promise<PoseSource>): PoseSource {
  let source = first;
  let start: StartPose | null = null;
  let known: Known | null = null;
  let isLocked = false;
  let isClosed = false;
  let revivals = 0;
  const read: PoseSource["read"] = async (picture, t) => {
    try {
      const reading = await source.read(picture, t);
      known = reading.known ?? known;
      return reading;
    } catch (error) {
      if (isClosed || revivals >= MOST_REVIVALS) throw error;
      revivals += 1;
      source.close();
      const next = await load(picture);
      if (isClosed) {
        next.close();
        throw error;
      }
      source = next;
      source.reset(start, known);
      if (isLocked) source.lock();
      return read(picture, t);
    }
  };
  return {
    get size() {
      return source.size;
    },
    read,
    lock() {
      isLocked = true;
      source.lock();
    },
    confirm: () => source.confirm(),
    doubt: () => source.doubt(),
    pick: (spot, isRunning) => source.pick(spot, isRunning),
    reset(pose, person = null) {
      [start, known, isLocked, revivals] = [pose, person, false, 0];
      source.reset(pose, person);
    },
    close() {
      isClosed = true;
      source.close();
    },
  };
}

/** Starts the pose model. The first picture is read by the caller: only then it is sure that everything works. */
export async function loadPoseSource(wish: ModelWish, needs: PoseNeeds, first: HTMLVideoElement): Promise<PoseSource> {
  const load = (picture: HTMLVideoElement | HTMLCanvasElement) => start(wish, needs, picture);
  return keepAlive(await load(first), load);
}

async function start(wish: ModelWish, needs: PoseNeeds, first: HTMLVideoElement | HTMLCanvasElement): Promise<PoseSource> {
  if (canWork()) {
    let source: PoseSource | null = null;
    try {
      source = await askWorker(wish, needs);
      await source.read(first, performance.now());
      return source;
    } catch {
      source?.close();
    }
  }
  const source = await onPage(wish, needs);
  await source.read(first, performance.now());
  return source;
}
