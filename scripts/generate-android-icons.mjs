/**
 * Generates the Android and iOS app icons, start screens and the notification icon from the brand emblem.
 * Run: node scripts/generate-android-icons.mjs
 */
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { badgeShape, onCanvas, tile } from "./lib/emblem.mjs";

const RES = "android/app/src/main/res";

const LAUNCHER_SIZES = {
  "mipmap-mdpi": 48,
  "mipmap-hdpi": 72,
  "mipmap-xhdpi": 96,
  "mipmap-xxhdpi": 144,
  "mipmap-xxxhdpi": 192,
};

const SPLASH_SIZES = {
  "drawable-port-mdpi": 320,
  "drawable-port-hdpi": 480,
  "drawable-port-xhdpi": 720,
  "drawable-port-xxhdpi": 960,
  "drawable-port-xxxhdpi": 1280,
};

const LAND_SPLASH_SIZES = {
  "drawable-land-mdpi": 320,
  "drawable-land-hdpi": 480,
  "drawable-land-xhdpi": 720,
  "drawable-land-xxhdpi": 960,
  "drawable-land-xxxhdpi": 1280,
};

const THEME = "#0a0a0a";
/** An adaptive icon is drawn on 108 units and shows 72 of them; a circle of 66 is always visible. */
const ADAPTIVE = 108 / 48;

const splash = (width, height) => onCanvas(width, height, { emblem: 0.34, background: THEME });

async function main() {
  for (const [folder, size] of Object.entries(LAUNCHER_SIZES)) {
    const dir = path.join(RES, folder);
    await mkdir(dir, { recursive: true });
    await tile(size, { radius: 0.22, emblem: 0.68 }).toFile(path.join(dir, "ic_launcher.png"));
    await tile(size, { radius: 0.5, emblem: 0.62 }).toFile(path.join(dir, "ic_launcher_round.png"));
    const full = Math.round(size * ADAPTIVE);
    await onCanvas(full, full, { emblem: 0.44 }).toFile(path.join(dir, "ic_launcher_foreground.png"));
  }

  for (const [folder, size] of Object.entries(SPLASH_SIZES)) {
    const dir = path.join(RES, folder);
    await mkdir(dir, { recursive: true });
    await splash(size, size * 2).toFile(path.join(dir, "splash.png"));
  }

  for (const [folder, size] of Object.entries(LAND_SPLASH_SIZES)) {
    const dir = path.join(RES, folder);
    await mkdir(dir, { recursive: true });
    await splash(size * 2, size).toFile(path.join(dir, "splash.png"));
  }

  const splashDir = path.join(RES, "drawable");
  await mkdir(splashDir, { recursive: true });
  await splash(480, 960).toFile(path.join(splashDir, "splash.png"));
  await badgeShape(96).toFile(path.join(splashDir, "ic_stat_kaify.png"));

  const iosIconDir = "ios/App/App/Assets.xcassets/AppIcon.appiconset";
  await mkdir(iosIconDir, { recursive: true });
  await tile(1024, { emblem: 0.68 }).toFile(path.join(iosIconDir, "AppIcon-512@2x.png"));

  const iosSplashDir = "ios/App/App/Assets.xcassets/Splash.imageset";
  await mkdir(iosSplashDir, { recursive: true });
  // The phone cuts the sides off this square, so the emblem stays small.
  for (const name of ["splash-2732x2732.png", "splash-2732x2732-1.png", "splash-2732x2732-2.png"]) {
    await onCanvas(2732, 2732, { emblem: 0.17, background: THEME }).toFile(path.join(iosSplashDir, name));
  }

  console.log("Android icons + splash + ic_stat_kaify + iOS icon/splash generated.");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
