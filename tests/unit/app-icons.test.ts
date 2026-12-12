import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { APP_ICONS, PAID_APP_ICON_IDS } from "@/lib/app-icons";

/**
 * K-122: an icon sold in the market must exist everywhere it is switched on,
 * or buying it would take gems for an icon the phone cannot show.
 */
const read = (p: string) => readFileSync(p, "utf8");
const pascal = (id: string) => id[0].toUpperCase() + id.slice(1);

describe("app icons for gems (K-122)", () => {
  it("the market shows the prices the database charges", () => {
    const sql = read("supabase/migrations/20261212140000_k122_app_icons_for_gems.sql");
    for (const icon of APP_ICONS.filter((i) => i.price > 0)) {
      expect(sql).toMatch(new RegExp(`when '${icon.id}'\\s+then v_price := ${icon.price};`));
    }
    const charged = [...sql.matchAll(/when '(\w+)'\s+then v_price/g)].map((m) => m[1]);
    expect(charged.sort()).toEqual([...PAID_APP_ICON_IDS].sort());
  });

  it("the classic icon is free and every other one costs gems", () => {
    expect(APP_ICONS.find((i) => i.id === "classic")?.price).toBe(0);
    expect(PAID_APP_ICON_IDS).not.toContain("classic");
    for (const id of PAID_APP_ICON_IDS) {
      expect(APP_ICONS.find((i) => i.id === id)!.price).toBeGreaterThan(0);
    }
  });

  it("every icon has a market preview", () => {
    for (const icon of APP_ICONS) expect(existsSync(`public/app-icons/${icon.id}.webp`)).toBe(true);
  });

  it("iOS has an alternate icon set for every paid icon, compiled into the app", () => {
    const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
    const swift = read("ios/App/App/AppIconPlugin.swift");
    const settings = [...pbx.matchAll(/ASSETCATALOG_COMPILER_ALTERNATE_APPICON_NAMES = "([^"]+)";/g)];
    expect(settings).toHaveLength(2); // Debug and Release
    for (const id of PAID_APP_ICON_IDS) {
      const set = `AppIcon-${pascal(id)}`;
      const dir = `ios/App/App/Assets.xcassets/${set}.appiconset`;
      const contents = JSON.parse(read(`${dir}/Contents.json`)) as { images: { filename: string; size: string }[] };
      expect(contents.images[0].size).toBe("1024x1024");
      expect(existsSync(`${dir}/${contents.images[0].filename}`)).toBe(true);
      for (const [, names] of settings) expect(names.split(" ")).toContain(set);
      expect(swift).toContain(`"${id}": "${set}"`);
    }
    expect(pbx).toContain("AppIconPlugin.swift in Sources");
    expect(pbx).toContain("MainViewController.swift in Sources");
    expect(read("ios/App/App/Base.lproj/Main.storyboard")).toContain('customClass="MainViewController" customModule="App"');
    expect(read("ios/App/App/MainViewController.swift")).toContain("registerPluginInstance(AppIconPlugin())");
  });

  it("Android launches through exactly one icon alias, the classic one by default", () => {
    const manifest = read("android/app/src/main/AndroidManifest.xml");
    const java = read("android/app/src/main/java/org/kaifyai/app/AppIconPlugin.java");
    const aliases = [...manifest.matchAll(/<activity-alias([\s\S]*?)<\/activity-alias>/g)].map((m) => m[1]);
    const launchers = aliases.filter((a) => a.includes("android.intent.category.LAUNCHER"));
    expect(launchers).toHaveLength(APP_ICONS.length);
    expect(manifest.match(/android\.intent\.category\.LAUNCHER/g)).toHaveLength(APP_ICONS.length);

    for (const icon of APP_ICONS) {
      const alias = launchers.find((a) => a.includes(`android:name=".Icon${pascal(icon.id)}"`));
      expect(alias, icon.id).toBeDefined();
      expect(alias).toContain('android:targetActivity=".MainActivity"');
      expect(alias).toContain(`android:enabled="${icon.id === "classic"}"`);
      expect(java).toContain(`"${icon.id}"`);
      if (icon.id === "classic") continue;
      expect(alias).toContain(`android:icon="@mipmap/ic_launcher_${icon.id}"`);
      expect(read(`android/app/src/main/res/mipmap-anydpi-v26/ic_launcher_${icon.id}.xml`)).toContain(
        `@mipmap/ic_launcher_${icon.id}_foreground`,
      );
      for (const dens of ["mdpi", "hdpi", "xhdpi", "xxhdpi", "xxxhdpi"]) {
        expect(existsSync(`android/app/src/main/res/mipmap-${dens}/ic_launcher_${icon.id}_foreground.webp`)).toBe(true);
      }
    }
    expect(read("android/app/src/main/res/values/ic_launcher_background.xml")).toContain("ic_launcher_legend_background");
    expect(read("android/app/src/main/java/org/kaifyai/app/MainActivity.java")).toMatch(
      /registerPlugin\(AppIconPlugin\.class\);\s+super\.onCreate/,
    );
  });
});
