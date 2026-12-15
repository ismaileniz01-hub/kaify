import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/supabase/env", () => ({
  getSupabaseServerEnv: () => ({ url: "https://auth.test", serviceRoleKey: "service-key-for-tests" }),
}));
vi.mock("@/lib/logger", () => ({ logger: { warn: vi.fn(), info: vi.fn(), error: vi.fn() } }));

import { lookupConfirmedAccount } from "@/lib/auth/account-lookup-server";

const fetchMock = vi.fn();

function usersResponse(users: unknown[], status = 200) {
  return new Response(JSON.stringify({ users }), {
    status,
    headers: { "content-type": "application/json" },
  });
}

describe("lookupConfirmedAccount", () => {
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("finds a confirmed account by exact, case-insensitive address", async () => {
    fetchMock.mockResolvedValue(
      usersResponse([
        { email: "amember@example.com", email_confirmed_at: "2026-01-01" },
        { email: "Member@Example.com", email_confirmed_at: "2026-01-02" },
      ]),
    );
    await expect(lookupConfirmedAccount("  member@example.COM ")).resolves.toBe("found");
    const url = String(fetchMock.mock.calls[0][0]);
    expect(url).toContain("/auth/v1/admin/users?");
    expect(url).toContain("filter=member%40example.com");
  });

  it("treats an unconfirmed row (created by a typed address) as missing", async () => {
    fetchMock.mockResolvedValue(usersResponse([{ email: "new@example.com", email_confirmed_at: null }]));
    await expect(lookupConfirmedAccount("new@example.com")).resolves.toBe("missing");
  });

  it("accepts confirmed_at when email_confirmed_at is absent", async () => {
    fetchMock.mockResolvedValue(usersResponse([{ email: "apple@example.com", confirmed_at: "2026-03-01" }]));
    await expect(lookupConfirmedAccount("apple@example.com")).resolves.toBe("found");
  });

  it("only partial matches on a short page means missing", async () => {
    fetchMock.mockResolvedValue(usersResponse([{ email: "xmember@example.com", email_confirmed_at: "2026-01-01" }]));
    await expect(lookupConfirmedAccount("member@example.com")).resolves.toBe("missing");
  });

  it("a full page of partial matches is unknown (fails open)", async () => {
    const page = Array.from({ length: 50 }, (_, i) => ({ email: `x${i}member@example.com`, email_confirmed_at: "2026-01-01" }));
    fetchMock.mockResolvedValue(usersResponse(page));
    await expect(lookupConfirmedAccount("member@example.com")).resolves.toBe("unknown");
  });

  it("an error status or a network failure is unknown (fails open)", async () => {
    fetchMock.mockResolvedValueOnce(usersResponse([], 500));
    await expect(lookupConfirmedAccount("member@example.com")).resolves.toBe("unknown");
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    await expect(lookupConfirmedAccount("member@example.com")).resolves.toBe("unknown");
  });
});
