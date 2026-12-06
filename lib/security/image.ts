import sharp, { type Sharp } from "sharp";
import { ApiError } from "@/lib/api/errors";

export type ValidatedImage = {
  buffer: Buffer;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  ext: "jpg" | "png" | "webp";
};

const MAX_OUTPUT_BYTES = 5 * 1024 * 1024;

/**
 * Decoders we accept (K-092). sharp otherwise also parses SVG (librsvg), TIFF,
 * PDF and more, which widens the parser surface for no product need.
 */
const ALLOWED_INPUT_FORMATS = new Set(["jpeg", "png", "webp", "heif", "gif"]);

/** Decompression-bomb guard: well above a 48 MP phone photo. */
const MAX_INPUT_PIXELS = 60_000_000;

function openImage(input: Buffer): Sharp {
  return sharp(input, { failOn: "error", limitInputPixels: MAX_INPUT_PIXELS }).rotate();
}

/**
 * K-004: sharp throws on bytes it cannot decode. Those surfaced as 500s, and
 * 25 bad uploads in five minutes switched AI off for everyone (degraded mode).
 * A decode failure is invalid input.
 */
async function decodeOrReject<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError("VALIDATION_ERROR", "Invalid image file.");
  }
}

function assertAllowedFormat(format: string | undefined): void {
  if (!format || !ALLOWED_INPUT_FORMATS.has(format)) {
    throw new ApiError("VALIDATION_ERROR", "Unsupported image format.");
  }
}
const STORED_MAX_DIMENSION = 2048;

/**
 * Long-edge cap for images sent to the vision model. Gemini bills by image
 * resolution (tiling), so ~1280px keeps body/food detail while cutting input
 * tokens dramatically versus a full-res phone photo. Tunable via env.
 */
const VISION_MAX_DIMENSION = (() => {
  const raw = Number.parseInt(process.env.AI_VISION_MAX_DIMENSION ?? "", 10);
  return Number.isFinite(raw) && raw >= 512 ? raw : 1280;
})();

/**
 * Prepares an uploaded photo for the vision model: validates the bytes via
 * sharp (magic-byte re-encode, strips metadata), downscales to the vision cap,
 * and returns a compact JPEG. The analyze flow does NOT store the raw image, so
 * this only affects the AI-bound copy — no user-visible quality is lost.
 */
export async function prepareVisionImage(
  base64: string,
): Promise<{ base64: string; mimeType: "image/jpeg" }> {
  return decodeOrReject(() => prepareVisionImageUnchecked(base64));
}

async function prepareVisionImageUnchecked(
  base64: string,
): Promise<{ base64: string; mimeType: "image/jpeg" }> {
  const input = Buffer.from(base64, "base64");
  if (input.byteLength === 0) {
    throw new ApiError("VALIDATION_ERROR", "Empty image.");
  }
  if (input.byteLength > MAX_OUTPUT_BYTES) {
    throw new ApiError("VALIDATION_ERROR", "The image cannot be larger than 5 MB.");
  }

  const pipeline = openImage(input);
  const meta = await pipeline.metadata();
  assertAllowedFormat(meta.format);
  if (!meta.width || !meta.height || meta.width < 1 || meta.height < 1) {
    throw new ApiError("VALIDATION_ERROR", "Invalid image file.");
  }

  const buffer = await pipeline
    .resize({
      width: VISION_MAX_DIMENSION,
      height: VISION_MAX_DIMENSION,
      fit: "inside",
      withoutEnlargement: true,
    })
    .jpeg({ quality: 80, mozjpeg: true })
    .toBuffer();

  return { base64: buffer.toString("base64"), mimeType: "image/jpeg" };
}

/**
 * Validates image bytes via sharp (magic-byte check + re-encode).
 * Strips metadata and rejects polyglot / non-image payloads.
 */
export async function validateAndProcessImage(
  input: Buffer,
  declaredMime: "image/jpeg" | "image/png" | "image/webp",
): Promise<ValidatedImage> {
  return decodeOrReject(() => validateAndProcessImageUnchecked(input, declaredMime));
}

async function validateAndProcessImageUnchecked(
  input: Buffer,
  declaredMime: "image/jpeg" | "image/png" | "image/webp",
): Promise<ValidatedImage> {
  if (input.byteLength === 0) {
    throw new ApiError("VALIDATION_ERROR", "Empty image.");
  }
  if (input.byteLength > MAX_OUTPUT_BYTES) {
    throw new ApiError("VALIDATION_ERROR", "The image cannot be larger than 5 MB.");
  }

  const pipeline = openImage(input);
  const meta = await pipeline.metadata();
  assertAllowedFormat(meta.format);

  if (!meta.width || !meta.height || meta.width < 1 || meta.height < 1) {
    throw new ApiError("VALIDATION_ERROR", "Invalid image file.");
  }

  const resized = pipeline.resize({
    width: STORED_MAX_DIMENSION,
    height: STORED_MAX_DIMENSION,
    fit: "inside",
    withoutEnlargement: true,
  });

  let mimeType: ValidatedImage["mimeType"];
  let ext: ValidatedImage["ext"];
  let buffer: Buffer;

  if (declaredMime === "image/png") {
    buffer = await resized.png({ compressionLevel: 9 }).toBuffer();
    mimeType = "image/png";
    ext = "png";
  } else if (declaredMime === "image/webp") {
    buffer = await resized.webp({ quality: 85 }).toBuffer();
    mimeType = "image/webp";
    ext = "webp";
  } else {
    buffer = await resized.jpeg({ quality: 85, mozjpeg: true }).toBuffer();
    mimeType = "image/jpeg";
    ext = "jpg";
  }

  if (buffer.byteLength > MAX_OUTPUT_BYTES) {
    throw new ApiError("VALIDATION_ERROR", "The image is too large after processing.");
  }

  return { buffer, mimeType, ext };
}
