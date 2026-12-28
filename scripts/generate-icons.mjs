/**
 * Generates the web icons from the brand emblem.
 * Run: node scripts/generate-icons.mjs
 *
 * Outputs to public/icons/:
 *  - icon-192.png, icon-512.png           (rounded tile)
 *  - maskable-192.png, maskable-512.png   (full tile, emblem in the safe zone)
 *  - apple-touch-icon.png (180)           (full opaque tile — iOS rounds it)
 *  - badge-72.png                         (white shape, Android tints it)
 * Also app/icon.png (Next.js favicon), public/favicon-32.png,
 * public/kaify-logo.png (placeholder picture), its copy in the native shell,
 * public/brand/kaify-ai-emblem.png and the market's preview of the usual icon.
 */
import sharp from "sharp";
import { mkdir } from "node:fs/promises";
import { badgeShape, tile } from "./lib/emblem.mjs";

async function main() {
  await mkdir("public/icons", { recursive: true });
  const round = { radius: 0.22, emblem: 0.68 };
  await Promise.all([
    tile(192, round).toFile("public/icons/icon-192.png"),
    tile(512, round).toFile("public/icons/icon-512.png"),
    tile(192, { emblem: 0.56 }).toFile("public/icons/maskable-192.png"),
    tile(512, { emblem: 0.56 }).toFile("public/icons/maskable-512.png"),
    tile(180, { emblem: 0.66 }).toFile("public/icons/apple-touch-icon.png"),
    badgeShape(72).toFile("public/icons/badge-72.png"),
    tile(192, round).toFile("app/icon.png"),
    // Hardly any room at this size, so the emblem fills the tile.
    tile(32, { radius: 0.2, emblem: 0.86 }).toFile("public/favicon-32.png"),
    tile(512, round).toFile("public/kaify-logo.png"),
    tile(512, round).toFile("native-app/public/kaify-logo.png"),
    tile(1024, round).toFile("public/brand/kaify-ai-emblem.png"),
    sharp(await tile(192, round).toBuffer()).webp({ quality: 90 }).toFile("public/app-icons/classic.webp"),
  ]);
  console.log("Web icons generated.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
