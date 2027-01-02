import { describe, expect, it } from "vitest";
import {
  mintAvatarViewToken,
  publicAvatarSrc,
  verifyAvatarViewToken,
} from "@/lib/security/avatar-access-token";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const UUID_A = "550e8400-e29b-41d4-a716-446655440000";
const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

describe("no person on the leaderboard (SEC-009)", () => {
  it("avatar view tokens do not contain the UUID in plaintext", () => {
    const token = mintAvatarViewToken(UUID_A);
    expect(token).not.toMatch(UUID_RE);
    expect(Buffer.from(token, "base64url").toString("utf8")).not.toContain(UUID_A);
    expect(verifyAvatarViewToken(token)).toBe(UUID_A);
    expect(publicAvatarSrc(UUID_A)).toContain("/api/media/avatar?t=");
    expect(publicAvatarSrc(UUID_A)).not.toMatch(UUID_RE);
  });

  it("rejects expired or tampered tokens", () => {
    const token = mintAvatarViewToken(UUID_A, Date.now() - 3 * 60 * 60 * 1000);
    expect(verifyAvatarViewToken(token)).toBeNull();
    expect(verifyAvatarViewToken("aaaa")).toBeNull();
  });

  it("the person-by-person board has no address left", () => {
    for (const route of ["leaderboard", "leaderboard/global", "v1/leaderboard/global"]) {
      expect(existsSync(join(process.cwd(), "app/api", route, "route.ts")), route).toBe(false);
    }
  });

  it("the board services read country totals only, never names, photos or ids", () => {
    for (const file of ["leaderboard.service.ts", "leaderboard-snapshot.service.ts"]) {
      const src = readFileSync(join(process.cwd(), "lib/services", file), "utf8");
      expect(src).toContain("get_country_leaderboard");
      expect(src).not.toMatch(/get_global_leaderboard|get_user_rank|display_name|avatar|user_id/);
    }
  });
});
