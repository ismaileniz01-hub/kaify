/**
 * K-115: the Android app had no native crash reporting, so crashes and ANRs
 * on users' phones were invisible. sentry-android reports them; the DSN comes
 * from the build environment (empty = SDK off) and nothing personal is sent.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(path, "utf8");

describe("Android crash reporting (K-115)", () => {
  const gradle = read("android/app/build.gradle");
  const manifest = read("android/app/src/main/AndroidManifest.xml");

  it("ships the Sentry Android SDK", () => {
    expect(gradle).toMatch(/implementation "io\.sentry:sentry-android:\$sentryAndroidVersion"/);
    expect(read("android/variables.gradle")).toMatch(/sentryAndroidVersion = '\d+\.\d+\.\d+'/);
  });

  it("takes the DSN from the build environment, never from the repository", () => {
    expect(gradle).toMatch(/sentryDsn: \(System\.getenv\("SENTRY_DSN_ANDROID"\) \?: System\.getenv\("NEXT_PUBLIC_SENTRY_DSN"\) \?: ""\)/);
    expect(manifest).toContain('<meta-data android:name="io.sentry.dsn" android:value="${sentryDsn}" />');
    for (const file of [gradle, manifest, read("codemagic.yaml")]) {
      expect(file).not.toMatch(/https:\/\/[0-9a-f]+@[\w.]*sentry\.io/);
    }
  });

  it("sends no personal data, screenshots or view hierarchy", () => {
    expect(manifest).toContain('<meta-data android:name="io.sentry.send-default-pii" android:value="false" />');
    expect(manifest).toContain('<meta-data android:name="io.sentry.attach-screenshot" android:value="false" />');
    expect(manifest).toContain('<meta-data android:name="io.sentry.attach-view-hierarchy" android:value="false" />');
  });

  it("keeps line numbers in release stack traces", () => {
    expect(read("android/app/proguard-rules.pro")).toMatch(/^-keepattributes SourceFile,LineNumberTable$/m);
  });
});
