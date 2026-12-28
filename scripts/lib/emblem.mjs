/** Draws the brand emblem (public/brand/kaify-mark.svg) on tiles, for the icon scripts. */
import { readFileSync } from "node:fs";
import sharp from "sharp";

export const TILE = "#120c24";
const inside = readFileSync("public/brand/kaify-mark.svg", "utf8").replace(/^<svg[^>]*>|<\/svg>\s*$/g, "");

/** `emblem` is the part of the width it takes; without `background` the picture stays see-through. */
function drawing(width, height, { emblem, radius = 0, background, shape = inside }) {
  const size = Math.min(width, height) * emblem;
  const back = background ? `<rect width="${width}" height="${height}" rx="${width * radius}" fill="${background}"/>` : "";
  const at = `translate(${(width - size) / 2} ${(height - size) / 2}) scale(${size / 100})`;
  return sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${back}<g transform="${at}">${shape}</g></svg>`,
    ),
  );
}

/** The emblem on its dark tile. Without a radius there is no transparency left, as iOS asks. */
export function tile(size, { emblem, radius = 0 }) {
  const picture = drawing(size, size, { emblem, radius, background: TILE });
  return (radius ? picture : picture.flatten({ background: TILE })).png({ compressionLevel: 9 });
}

/** The emblem alone, in the middle of a picture. */
export function onCanvas(width, height, { emblem, background }) {
  const picture = drawing(width, height, { emblem, background });
  return (background ? picture.flatten({ background }) : picture).png({ compressionLevel: 9 });
}

/** All white on nothing: the system gives it a colour. */
export function badgeShape(size) {
  return drawing(size, size, { emblem: 0.94, shape: inside.replace(/fill="#[0-9a-f]{6}"/g, 'fill="#fff"') }).png();
}
