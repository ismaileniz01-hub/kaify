import type { Spot } from "./focus";
import { loadPoseReader } from "./pose";
import { readWith, type ModelSize, type ModelWish, type PoseNeeds, type PoseReader, type Reading } from "./pose-reader";
import type { StartPose } from "./start-poses";

/** What the page asks for. */
export type Order =
  | { do: "load"; wish: ModelWish; needs: PoseNeeds }
  | { do: "read"; picture: ImageBitmap; t: number }
  | { do: "lock" }
  | { do: "doubt" }
  | { do: "pick"; spot: Spot }
  | { do: "reset"; start: StartPose | null };

export type Answer = { is: "loaded"; size: ModelSize } | { is: "read"; reading: Reading } | { is: "failed"; why: string };

const answer = (message: Answer) => postMessage(message);
let reader: PoseReader | null = null;

// Reading a picture takes 15 to 60 milliseconds. Here it never holds up the page.
addEventListener("message", async ({ data }: MessageEvent<Order>) => {
  try {
    if (data.do === "load") {
      reader = await loadPoseReader(data.wish, data.needs);
      answer({ is: "loaded", size: reader.size });
    } else if (data.do === "read") {
      const reading = reader && readWith(reader, data.picture, data.t);
      data.picture.close();
      if (reading) answer({ is: "read", reading });
    } else if (data.do === "lock") reader?.lock();
    else if (data.do === "doubt") reader?.doubt();
    else if (data.do === "pick") reader?.pick(data.spot);
    else reader?.reset(data.start);
  } catch (error) {
    answer({ is: "failed", why: String(error) });
  }
});
