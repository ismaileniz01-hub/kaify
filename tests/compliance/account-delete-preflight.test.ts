/**
 * K-009: a database blocker must stop account deletion BEFORE the
 * subscription is cancelled or the avatar removed.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const h = vi.hoisted(() => ({
  calls: [] as string[],
  preflight: { data: null as string | null, error: null as { message: string } | null },
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/cache/invalidate", () => ({
  purgeUserCaches: async () => {
    h.calls.push("purge");
  },
}));
vi.mock("@/lib/events/emit", () => ({ emitDomainEvent: () => undefined }));
vi.mock("@/lib/services/account-erasure.service", () => ({
  eraseResidualPersonalData: async () => {
    h.calls.push("erase");
    return [];
  },
}));
vi.mock("@/lib/services/billing-portal.service", () => ({
  cancelUserSubscriptionsImmediately: async () => {
    h.calls.push("cancel");
  },
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminSupabaseClient: () => ({
    rpc: async (name: string) => {
      h.calls.push(`rpc:${name}`);
      return h.preflight;
    },
    storage: {
      from: () => ({
        list: async () => {
          h.calls.push("avatar.list");
          return { data: [] };
        },
        remove: async () => ({ data: null }),
      }),
    },
    auth: {
      admin: {
        getUserById: async () => ({ data: { user: { email: "a@example.com" } }, error: null }),
        deleteUser: async () => {
          h.calls.push("deleteUser");
          return { error: null };
        },
      },
    },
  }),
}));

import { deleteUserAccount } from "@/lib/services/account.service";

const USER = "40000000-0000-4000-8000-0000000000a1";

describe("account deletion preflight (K-009)", () => {
  beforeEach(() => {
    h.calls = [];
    h.preflight = { data: null, error: null };
  });

  it("a database blocker stops deletion before any side effect", async () => {
    h.preflight = {
      data: '23503: update or delete on table "profiles" violates foreign key constraint',
      error: null,
    };
    await expect(deleteUserAccount(USER)).rejects.toMatchObject({ code: "INTERNAL_ERROR" });
    expect(h.calls).toEqual(["rpc:account_delete_preflight"]);
  });

  it("a clean preflight runs the full deletion in order", async () => {
    await deleteUserAccount(USER);
    expect(h.calls).toEqual([
      "rpc:account_delete_preflight",
      "cancel",
      "erase",
      "avatar.list",
      "deleteUser",
      "purge",
    ]);
  });

  it("an unavailable preflight does not block a user from deleting", async () => {
    h.preflight = { data: null, error: { message: "function not found" } };
    await deleteUserAccount(USER);
    expect(h.calls).toContain("deleteUser");
  });
});
