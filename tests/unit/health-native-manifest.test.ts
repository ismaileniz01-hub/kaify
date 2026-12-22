import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("native health manifests", () => {
  it("declares HealthKit usage strings", () => {
    const plist = readFileSync(
      join(process.cwd(), "ios/App/App/Info.plist"),
      "utf8",
    );
    expect(plist).toContain("NSHealthShareUsageDescription");
    expect(plist).toContain("NSHealthUpdateUsageDescription");
  });

  it("points Health Connect at the public privacy policy", () => {
    const xml = readFileSync(
      join(process.cwd(), "android/app/src/main/res/values/strings.xml"),
      "utf8",
    );
    expect(xml).toContain("health_connect_privacy_policy_url");
    expect(xml).toContain("https://kaifyai.org/privacy");
  });

  it("raises Android minSdk for Health Connect", () => {
    const gradle = readFileSync(
      join(process.cwd(), "android/variables.gradle"),
      "utf8",
    );
    expect(gradle).toMatch(/minSdkVersion\s*=\s*26/);
  });

  it("declares Health Connect step permissions and rationale", () => {
    const xml = readFileSync(
      join(process.cwd(), "android/app/src/main/AndroidManifest.xml"),
      "utf8",
    );
    expect(xml).toContain("android.permission.health.READ_STEPS");
    expect(xml).toContain("android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND");
    // Steps come from Health Connect, not the phone's sensor (Play policy: no unused permissions).
    expect(xml).not.toContain("android.permission.ACTIVITY_RECOGNITION");
    expect(xml).toContain("com.google.android.apps.healthdata");
    expect(xml).toContain("androidx.health.ACTION_SHOW_PERMISSIONS_RATIONALE");
    expect(xml).toContain("android.intent.category.HEALTH_PERMISSIONS");
  });

  it("enables basic HealthKit without clinical health-records access", () => {
    const entitlementsPath = join(
      process.cwd(),
      "ios/App/App/App.entitlements",
    );
    const entitlements = readFileSync(entitlementsPath, "utf8");

    // Plist parse sanity: well-formed XML plist with a single dict.
    expect(entitlements).toMatch(
      /<!DOCTYPE plist PUBLIC "-\/\/Apple\/\/DTD PLIST 1\.0\/\/EN"/,
    );
    expect(entitlements).toMatch(/<plist version="1\.0">/);
    expect(entitlements.match(/<dict>/g)?.length).toBe(1);
    expect(entitlements.match(/<\/dict>/g)?.length).toBe(1);
    expect(entitlements).toMatch(/<\/plist>\s*$/);

    expect(entitlements).toMatch(
      /<key>com\.apple\.developer\.healthkit<\/key>\s*<true\/>/,
    );
    // Owner's pick 2c: steps reach Kaify in the background too.
    expect(entitlements).toMatch(
      /<key>com\.apple\.developer\.healthkit\.background-delivery<\/key>\s*<true\/>/,
    );
    expect(entitlements).not.toContain("com.apple.developer.healthkit.access");
    expect(entitlements).not.toContain("health-records");
    expect(entitlements).not.toMatch(/clinical/i);

    const pbx = readFileSync(
      join(process.cwd(), "ios/App/App.xcodeproj/project.pbxproj"),
      "utf8",
    );
    expect(pbx).toContain("CODE_SIGN_ENTITLEMENTS = App/App.entitlements");
    expect(pbx).not.toContain("health-records");
    expect(pbx).not.toContain("com.apple.developer.healthkit.access");
  });

  it("registers the native step-sync plugin and its background work on both platforms", () => {
    const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8");
    expect(read("ios/App/App/MainViewController.swift")).toContain("KaifyHealthSyncPlugin()");
    expect(read("ios/App/App/AppDelegate.swift")).toContain("HealthBackgroundSync.shared.startIfConfigured()");
    const pbx = read("ios/App/App.xcodeproj/project.pbxproj");
    for (const file of ["HealthBackgroundSync.swift", "KaifyHealthSyncPlugin.swift"]) {
      expect(pbx).toContain(`${file} in Sources`);
    }
    expect(read("android/app/src/main/java/org/kaifyai/app/MainActivity.java")).toContain(
      "registerPlugin(HealthSyncPlugin.class)",
    );
    // The device token only ever goes to Kaify's own API.
    for (const path of [
      "ios/App/App/HealthBackgroundSync.swift",
      "android/app/src/main/java/org/kaifyai/app/health/StepUploader.kt",
    ]) {
      expect(read(path)).toContain('"https://kaifyai.org/api/health/steps/background"');
    }
  });
});
