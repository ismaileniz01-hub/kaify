/**
 * K-093: a replaced avatar (other extension) or a removed one stayed in the
 * private bucket and in the signed-URL cache. They are now deleted.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const list = vi.fn();
const remove = vi.fn();
const cacheDelete = vi.hoisted(() => vi.fn());

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({ storage: { from: () => ({ list, remove }) } }),
}));
vi.mock("@/lib/cache", () => ({ cacheDelete, cacheGet: vi.fn(), cacheSet: vi.fn() }));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), error: vi.fn(), info: vi.fn() } }));

beforeEach(() => {
  list.mockReset();
  remove.mockReset();
  cacheDelete.mockReset();
  list.mockResolvedValue({ data: [{ name: "avatar.jpg" }, { name: "avatar.webp" }], error: null });
  remove.mockResolvedValue({ data: null, error: null });
});

describe("removeStaleAvatarObjects (K-093)", () => {
  it("keeps the current avatar and deletes the old one", async () => {
    const { removeStaleAvatarObjects } = await import("@/lib/services/avatar-storage.service");
    await removeStaleAvatarObjects(USER, `${USER}/avatar.webp`);
    expect(remove).toHaveBeenCalledWith([`${USER}/avatar.jpg`]);
    expect(cacheDelete).toHaveBeenCalledTimes(1);
  });

  it("deletes everything when the avatar is removed", async () => {
    const { removeStaleAvatarObjects } = await import("@/lib/services/avatar-storage.service");
    await removeStaleAvatarObjects(USER, null);
    expect(remove).toHaveBeenCalledWith([`${USER}/avatar.jpg`, `${USER}/avatar.webp`]);
  });

  it("a storage failure does not throw", async () => {
    remove.mockResolvedValue({ data: null, error: { message: "boom" } });
    const { removeStaleAvatarObjects } = await import("@/lib/services/avatar-storage.service");
    await expect(removeStaleAvatarObjects(USER, null)).resolves.toBeUndefined();
  });

  it("upload and removal both clean up", () => {
    const upload = readFileSync(join(process.cwd(), "app/api/profile/avatar/route.ts"), "utf8");
    expect(upload).toMatch(/removeStaleAvatarObjects\(user\.id, path\)/);
    const profile = readFileSync(join(process.cwd(), "lib/services/profile.service.ts"), "utf8");
    expect(profile).toMatch(/patch\.avatarUrl === null\) await removeStaleAvatarObjects\(userId, null\)/);
  });
});
