/**
 * The local design preview answers /api/* with sample data so signed-in
 * screens can be designed without an account. It must never reach a real
 * build: only an explicit NEXT_PUBLIC_DESIGN_PREVIEW=1 loads it, and no CI,
 * deploy or native config may set that.
 */
import { existsSync, readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DEPLOY_CONFIGS = [
  ".github/workflows/ci.yml",
  ".github/workflows/db-backup.yml",
  ".github/workflows/ops-watch.yml",
  ".github/workflows/db-migrations.yml",
  ".github/workflows/restore-drill.yml",
  ".github/workflows/security-scan.yml",
  "railway.json",
  "codemagic.yaml",
  "next.config.mjs",
  "capacitor.config.ts",
  "Dockerfile",
];

describe("design preview gate", () => {
  it("boot only loads the shim behind the explicit flag", () => {
    const boot = readFileSync("lib/design-preview/boot.ts", "utf8");
    // Only NODE_ENV is a constant in every build; it is what removes the sample data.
    expect(boot).toMatch(/process\.env\.NODE_ENV !== "production" &&\s+process\.env\.NEXT_PUBLIC_DESIGN_PREVIEW === "1"/);
    expect(boot).not.toMatch(/^import .*install/m);
  });

  it("no CI, deploy or native config turns it on", () => {
    for (const file of DEPLOY_CONFIGS.filter((f) => existsSync(f))) {
      expect(readFileSync(file, "utf8"), file).not.toContain("NEXT_PUBLIC_DESIGN_PREVIEW");
    }
  });
});

describe("design preview shim", () => {
  const realFetch = vi.fn(async () => new Response("real"));

  beforeEach(() => {
    vi.resetModules();
    realFetch.mockClear();
    const win = { location: { href: "http://localhost:3130/analytics", origin: "http://localhost:3130" }, fetch: realFetch };
    vi.stubGlobal("window", win);
    vi.stubGlobal("document", { cookie: "" });
  });

  afterEach(() => vi.unstubAllGlobals());

  async function install() {
    const mod = await import("@/lib/design-preview/install");
    mod.installDesignPreview();
    return (globalThis as unknown as { window: { fetch: typeof fetch } }).window.fetch;
  }

  it("serves samples for the client's /api/v1 paths and sets the session hint", async () => {
    const shimmed = await install();
    const res = await shimmed("/api/v1/analytics");
    const body = (await res.json()) as { success: boolean; data: { weekWorkoutsCompleted: number } };
    expect(body.success).toBe(true);
    expect(body.data.weekWorkoutsCompleted).toBeGreaterThan(0);
    expect((globalThis as unknown as { document: { cookie: string } }).document.cookie).toContain("=1");
  });

  it("refuses writes and passes other origins through", async () => {
    const shimmed = await install();
    const write = await shimmed("/api/v1/food/log", { method: "POST" });
    expect(write.status).toBe(403);
    await shimmed("https://cdn.example.com/a.png");
    expect(realFetch).toHaveBeenCalledTimes(1);
  });
});
