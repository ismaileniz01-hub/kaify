/**
 * K-054: README and runbooks described another system (Vercel hosting, OTP
 * only, mandatory MFA, self-scored 93/100). Current docs must name Railway and
 * must not present Vercel as the host; old self-assessments live in
 * docs/archive with a note that they are historical.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

function markdown(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return name === "archive" ? [] : markdown(path);
    return name.endsWith(".md") ? [path] : [];
  });
}

describe("docs describe the running system (K-054)", () => {
  it("the README names Railway, Creem and the real sign-in methods", () => {
    const readme = readFileSync("README.md", "utf8");
    expect(readme).toMatch(/Railway/);
    expect(readme).toMatch(/Creem/);
    expect(readme).toMatch(/email \+ password/);
    expect(readme).not.toMatch(/Vercel/);
  });

  it("no current doc presents Vercel as the host", () => {
    const offenders = markdown("docs").filter((file) =>
      /on Vercel\b|Vercel Serverless|\| \*\*Vercel\*\* \| Hosting|Supabase Auth, Vercel|Supabase \+ Vercel|Vercel (?:analytics|cold starts|Edge|production|project)/.test(readFileSync(file, "utf8")),
    );
    expect(offenders).toEqual([]);
  });

  it("old self-assessments are archived with a warning", () => {
    expect(readFileSync("docs/archive/README.md", "utf8")).toMatch(/not\*\* a description of the\s+current system/);
    expect(() => statSync("audit")).toThrow();
  });
});
