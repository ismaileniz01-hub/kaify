import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(join(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");

// Apps built with Xcode 27 that lack the scene life cycle are stopped by iOS at launch.
describe("the iPhone app opens when built with Xcode 27", () => {
  const plist = read("ios/App/App/Info.plist");
  const scene = read("ios/App/App/SceneDelegate.swift");
  const pbx = read("ios/App/App.xcodeproj/project.pbxproj");

  it("declares its scene and the class that owns the window", () => {
    expect(plist).toContain("<key>UIApplicationSceneManifest</key>");
    expect(plist).toContain("<string>$(PRODUCT_MODULE_NAME).SceneDelegate</string>");
    // A storyboard here would load a second, hidden web view on every launch.
    expect(plist).not.toContain("UISceneStoryboardFile");
    expect(read("ios/App/App/AppDelegate.swift")).toContain("configuration.delegateClass = SceneDelegate.self");
  });

  it("opens our own view controller and passes sign-in links on", () => {
    expect(scene).toContain("rootViewController = MainViewController()");
    expect(scene).toContain("SceneDelegateProxy.shared.scene(scene, willConnectTo: session");
    expect(scene).toContain("SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)");
  });

  it("compiles the file into the app, with a fixed Xcode version", () => {
    expect(pbx.match(/SceneDelegate\.swift in Sources \*\//g)).toHaveLength(2);
    expect(pbx.match(/SceneDelegate\.swift \*\//g)!.length).toBeGreaterThanOrEqual(3);
    expect(read("codemagic.yaml")).not.toContain("xcode: latest");
  });
});
