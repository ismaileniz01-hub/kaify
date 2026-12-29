/**
 * A text that the code asks for but no dictionary has is shown as its raw key,
 * for example "membership.cancel_title" as the heading of the cancel dialog.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import en from "@/lib/lang/en.json";
import help from "@/lib/lang/help/en.json";
import site from "@/lib/lang/site/en.json";
import { HELP_TOPICS } from "@/components/site/help/topics";

const files = execFileSync("git", ["ls-files", "app", "components", "lib", "native-app/src"], { encoding: "utf8" })
  .split("\n")
  .filter((file) => /\.tsx?$/.test(file));

/** The public pages bring texts of their own; the app must not rely on them. */
function textsFor(file: string): object {
  if (file.startsWith("components/site/help/")) return { ...en, ...site, ...help };
  if (/^components\/(site|checkout)\//.test(file)) return { ...en, ...site };
  return en;
}

describe("every text the code asks for exists", () => {
  it("has an English entry for each t(\"…\") call", () => {
    const missing: string[] = [];
    let seen = 0;
    for (const file of files) {
      const source = readFileSync(file, "utf8");
      const texts = textsFor(file);
      for (const match of source.matchAll(/\bt\(\s*"([a-z0-9_]+(?:\.[a-zA-Z0-9_]+)+)"/g)) {
        seen += 1;
        if (!(match[1]! in texts)) missing.push(`${file}: ${match[1]}`);
      }
    }
    expect(seen).toBeGreaterThan(1000);
    expect(missing).toEqual([]);
  });
});

describe("the help centre", () => {
  it("shows every question that has been written, each with its answer", () => {
    const shown = HELP_TOPICS.flatMap(([topic, count]) =>
      Array.from({ length: count }, (_, i) => [`help.${topic}.${i + 1}.q`, `help.${topic}.${i + 1}.a`]).flat(),
    );
    const written = Object.keys(help).filter((key) => /^help\.[a-z]+\.\d+\.[qa]$/.test(key));
    expect(shown.sort()).toEqual(written.sort());
    for (const [topic] of HELP_TOPICS) expect(help).toHaveProperty([`help.cat.${topic}`]);
  });
});
