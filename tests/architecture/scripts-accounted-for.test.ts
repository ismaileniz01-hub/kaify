/**
 * K-111: scripts/ held 68 one-off image scripts and an unrelated side project
 * (oda/). Every top-level script must be wired into package.json or a
 * workflow, or be documented in scripts/README.md as a manual tool.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

describe("scripts are accounted for (K-111)", () => {
  it("each top-level script is wired or documented", () => {
    const known = [
      readFileSync("package.json", "utf8"),
      readFileSync("scripts/README.md", "utf8"),
      ...readdirSync(".github/workflows").map((name) => readFileSync(`.github/workflows/${name}`, "utf8")),
      ...readdirSync("docs", { recursive: true })
        .map(String)
        .filter((name) => name.endsWith(".md"))
        .map((name) => readFileSync(`docs/${name}`, "utf8")),
    ].join("\n");
    const orphans = readdirSync("scripts")
      .filter((name) => /\.(mjs|cjs|js|ts)$/.test(name))
      .filter((name) => !known.includes(name));
    expect(orphans).toEqual([]);
  });

  it("the oda/ side project is gone", () => {
    expect(existsSync("oda")).toBe(false);
  });
});
