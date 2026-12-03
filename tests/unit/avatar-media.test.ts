/**
 * K-093: the public avatar proxy serves only the avatar the profile currently
 * points at. A removed or replaced file left in storage is never served.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const USER_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
let avatarUrl: string | null = null;
const download = vi.fn();
const list = vi.fn();

vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    from: () => ({
      select: () => ({
        eq: () => ({
          maybeSingle: async () => ({ data: { avatar_url: avatarUrl }, error: null }),
        }),
      }),
    }),
    storage: { from: () => ({ download, list }) },
  }),
}));

vi.mock("@/lib/security/avatar-access-token", () => ({
  verifyAvatarViewToken: (token: string) => (token === "valid" ? USER_ID : null),
}));

import { loadAvatarBytesForToken } from "@/lib/services/avatar-media.service";

function blob(text: string) {
  return { type: "image/webp", arrayBuffer: async () => new TextEncoder().encode(text).buffer };
}

describe("loadAvatarBytesForToken (K-093)", () => {
  beforeEach(() => {
    download.mockReset();
    list.mockReset();
    // Storage still holds an old avatar next to the current one.
    list.mockResolvedValue({ data: [{ name: "avatar.jpg" }, { name: "avatar.webp" }], error: null });
    download.mockImplementation(async (path: string) => ({ data: blob(path), error: null }));
  });

  it("serves nothing once the avatar was removed from the profile", async () => {
    avatarUrl = null;
    await expect(loadAvatarBytesForToken("valid")).resolves.toBeNull();
    expect(download).not.toHaveBeenCalled();
  });

  it("serves the current avatar, not an older file in the folder", async () => {
    avatarUrl = `${USER_ID}/avatar.webp`;
    const file = await loadAvatarBytesForToken("valid");
    expect(download).toHaveBeenCalledWith(`${USER_ID}/avatar.webp`);
    expect(new TextDecoder().decode(file!.body)).toBe(`${USER_ID}/avatar.webp`);
  });

  it("refuses a path outside the user's folder", async () => {
    avatarUrl = "bbbbbbbb-bbbb-4ccc-8ddd-eeeeeeeeeeee/avatar.webp";
    await expect(loadAvatarBytesForToken("valid")).resolves.toBeNull();
  });
});
