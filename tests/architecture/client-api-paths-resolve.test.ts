/**
 * K-051: the library "I did this today" button called /api/analytics/workout-log,
 * which resolveApiPath rewrites to /api/v1/analytics/workout-log — a route that
 * did not exist (404 in production for ~3 months). Every literal API path the
 * client calls must resolve to a route file that exports the method used.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { resolveApiPath } from "@/lib/api/resolve-api-path";

const ROOTS = ["app", "components", "lib", "hooks"];
const CALL = /api(Get|Post|Patch|Put|Delete)(?:<[^>]*>)?\(\s*"(\/api\/[^"]+)"/g;
const METHOD: Record<string, string> = {
  Get: "GET",
  Post: "POST",
  Patch: "PATCH",
  Put: "PUT",
  Delete: "DELETE",
};

function sourceFiles(dir: string): string[] {
  const abs = join(process.cwd(), dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs, { recursive: true, withFileTypes: true })
    .filter((e) => e.isFile() && /\.(ts|tsx)$/.test(e.name) && !/\.test\./.test(e.name))
    .map((e) => join(e.parentPath, e.name));
}

/** Route source for a URL path, following an `export { X } from "@/app/api/.../route"` re-export. */
function routeSource(urlPath: string): string | null {
  const file = join(process.cwd(), "app", urlPath.replace(/^\//, ""), "route.ts");
  if (!existsSync(file)) return null;
  let src = readFileSync(file, "utf8");
  const reexport = src.match(/from\s+["']@\/app\/(api\/[^"']+)\/route["']/);
  if (reexport) {
    const target = join(process.cwd(), "app", reexport[1]!, "route.ts");
    if (existsSync(target)) src += "\n" + readFileSync(target, "utf8");
  }
  return src;
}

function exportsMethod(src: string, method: string): boolean {
  const direct = new RegExp("export\\s+(?:const|async\\s+function|function)\\s+" + method + "\\b");
  const named = new RegExp("export\\s*\\{[^}]*\\b" + method + "\\b");
  return direct.test(src) || named.test(src);
}

const calls = new Map<string, Set<string>>();
for (const root of ROOTS) {
  for (const file of sourceFiles(root)) {
    for (const m of readFileSync(file, "utf8").matchAll(CALL)) {
      const path = m[2]!.split("?")[0]!;
      const set = calls.get(path) ?? new Set<string>();
      set.add(METHOD[m[1]!]!);
      calls.set(path, set);
    }
  }
}

describe("client API paths resolve to real routes (K-051)", () => {
  it("finds the client calls", () => {
    expect(calls.size).toBeGreaterThan(30);
  });

  it.each([...calls.keys()].sort())("%s", (path) => {
    const resolved = resolveApiPath(path).split("?")[0]!;
    const src = routeSource(resolved);
    expect(src, `${path} -> ${resolved} has no route.ts`).not.toBeNull();
    for (const method of calls.get(path)!) {
      expect(exportsMethod(src!, method), `${resolved} does not export ${method}`).toBe(true);
    }
  });
});
