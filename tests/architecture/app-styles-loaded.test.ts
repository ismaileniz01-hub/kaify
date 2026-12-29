import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** team-chat.css once existed without being loaded: the screen had no styles. */
describe("app stylesheets", () => {
  it("loads every file of app/styles/app in the app layout", () => {
    const layout = readFileSync(join(process.cwd(), "app/(app)/layout.tsx"), "utf8");
    const files = readdirSync(join(process.cwd(), "app/styles/app")).filter((file) => file.endsWith(".css"));
    expect(files.filter((file) => !layout.includes(`import "../styles/app/${file}";`))).toEqual([]);
  });
});
