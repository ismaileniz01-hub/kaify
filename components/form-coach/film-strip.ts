/** Longest side of a kept picture: sharp enough to be shown, small enough to keep many. */
const LONGEST = 960;
/** The pictures of about the last third of a second, also from a camera with 60 per second. */
const KEPT = 22;

type Picture = { t: number; sheet: HTMLCanvasElement };

/** Keeps the last pictures of the camera in memory for a moment, so that a body can be drawn on the very picture it was read from. */
export function createFilmStrip() {
  const pictures: Picture[] = [];
  return {
    /** Copies what the camera shows now. */
    push(video: HTMLVideoElement, t: number): HTMLCanvasElement | null {
      const { videoWidth, videoHeight } = video;
      if (!videoWidth || !videoHeight) return null;
      const picture = pictures.length < KEPT ? { t, sheet: document.createElement("canvas") } : pictures.shift()!;
      const { sheet } = picture;
      const scale = Math.min(1, LONGEST / Math.max(videoWidth, videoHeight));
      const [width, height] = [Math.round(videoWidth * scale), Math.round(videoHeight * scale)];
      if (sheet.width !== width) sheet.width = width;
      if (sheet.height !== height) sheet.height = height;
      sheet.getContext("2d")?.drawImage(video, 0, 0, width, height);
      picture.t = t;
      pictures.push(picture);
      return sheet;
    },
    /** The picture that was taken at `t` or last before it. */
    at: (t: number): Picture | null => pictures.findLast((one) => one.t <= t) ?? pictures[0] ?? null,
    clear() {
      // Safari frees the memory of a canvas only when it is empty.
      for (const { sheet } of pictures.splice(0)) sheet.width = sheet.height = 0;
    },
  };
}

/** While the model loads: the camera alone, in the same canvas and at the same size as later with the body on it. */
export function showCamera(canvas: HTMLCanvasElement | null, video: HTMLVideoElement) {
  const { videoWidth, videoHeight } = video;
  if (!canvas || !videoWidth || !videoHeight) return;
  if (canvas.width !== videoWidth) canvas.width = videoWidth;
  if (canvas.height !== videoHeight) canvas.height = videoHeight;
  canvas.getContext("2d")?.drawImage(video, 0, 0, videoWidth, videoHeight);
}
export type FilmStrip = ReturnType<typeof createFilmStrip>;
