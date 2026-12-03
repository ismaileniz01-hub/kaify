/**
 * K-092: uploads are decoded by sharp, which also parses SVG, TIFF and more.
 * Only photo formats are accepted; everything else is a validation error.
 */
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { prepareVisionImage, validateAndProcessImage } from "@/lib/security/image";

const SVG = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>',
);

async function raster(format: "png" | "jpeg" | "tiff"): Promise<Buffer> {
  return sharp({ create: { width: 8, height: 8, channels: 3, background: "#888" } })
    .toFormat(format)
    .toBuffer();
}

describe("image format allowlist (K-092)", () => {
  it("rejects SVG and TIFF for stored images", async () => {
    await expect(validateAndProcessImage(SVG, "image/png")).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
    await expect(validateAndProcessImage(await raster("tiff"), "image/jpeg")).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("rejects SVG for vision images", async () => {
    await expect(prepareVisionImage(SVG.toString("base64"))).rejects.toMatchObject({
      code: "VALIDATION_ERROR",
    });
  });

  it("accepts PNG and JPEG", async () => {
    await expect(validateAndProcessImage(await raster("png"), "image/png")).resolves.toMatchObject({
      mimeType: "image/png",
    });
    await expect(prepareVisionImage((await raster("jpeg")).toString("base64"))).resolves.toMatchObject({
      mimeType: "image/jpeg",
    });
  });
});
