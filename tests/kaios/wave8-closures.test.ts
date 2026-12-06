import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

describe("Wave 8 launch closures", () => {
  // K-052/K-053: the quota-refund and no-analytics-LLM checks on the chat
  // path are behavioural now (tests/unit/stream-coach-reply.test.ts).
  it("404 metadata is noindex", () => {
    const src = readFileSync(join(process.cwd(), "app/not-found.tsx"), "utf8");
    expect(src).toMatch(/index:\s*false/);
    expect(src).not.toContain("use client");
  });
});
