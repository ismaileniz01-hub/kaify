/**
 * A text that the code asks for but no dictionary has is shown as its raw key,
 * for example "membership.cancel_title" as the heading of the cancel dialog.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "@/lib/lang/en.json";

const files = execFileSync("git", ["ls-files", "app", "components", "lib", "native-app/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => /\.tsx?$/.test(file));

describe("every text the code asks for exists", () => {
  it("has an English entry for each t(\"…\") call", () => {
    const missing: string[] = [];
    let seen = 0;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      for (const match of source.matchAll(/\bt\(\s*"([a-z0-9_]+(?:\.[a-zA-Z0-9_]+)+)"/g)) {
        seen += 1;
        if (!(match[1]! in en)) missing.push(`${file}: ${match[1]}`);
      }
    }
    expect(seen).toBeGreaterThan(1000);
    expect(missing).toEqual([]);
  });
});
