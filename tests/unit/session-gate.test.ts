/**
 * Signed-in screens used to fall back to sample content ("Joe", 1000 gems, an
 * invented coach chat) when the session was missing or the server was down.
 */
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { loginPathFor, sessionGateView } from "@/lib/session/session-gate";
import { EMPTY_USER_PROFILE } from "@/lib/user";

const base = {
  pathname: "/welcome",
  isLoading: false,
  isAuthenticated: false,
  sessionError: false,
  guestReason: null,
  retrying: false,
} as const;

describe("session gate", () => {
  it("shows a member their page, also while a refresh failed behind it", () => {
    expect(sessionGateView({ ...base, isAuthenticated: true })).toBe("content");
    expect(sessionGateView({ ...base, isAuthenticated: true, sessionError: true })).toBe("content");
  });

  it("lets the page draw its own skeleton while the session loads", () => {
    expect(sessionGateView({ ...base, isLoading: true })).toBe("content");
  });

  it("says the server cannot be reached instead of showing a page", () => {
    for (const pathname of ["/welcome", "/messages", "/chat/kai", "/trophy-road", "/analytics"]) {
      expect(sessionGateView({ ...base, pathname, sessionError: true }), pathname).toBe("unreachable");
    }
    // Stays put while the retry runs: no flash of an empty page.
    expect(sessionGateView({ ...base, isLoading: true, retrying: true })).toBe("unreachable");
  });

  it("sends a visitor without a session to sign-in and back", () => {
    expect(sessionGateView({ ...base, guestReason: "no_session" })).toBe("leaving");
    expect(loginPathFor("/chat/kai", "no_session")).toBe("/login?next=%2Fchat%2Fkai");
    expect(loginPathFor("/settings", "signed_out")).toBe("/login");
  });

  it("leaves public pages alone", () => {
    for (const pathname of ["/login", "/signup", "/pricing"]) {
      expect(sessionGateView({ ...base, pathname, sessionError: true, guestReason: "no_session" }), pathname).toBe("content");
    }
  });

  it("wraps every signed-in screen", () => {
    expect(readFileSync("components/providers/AppShellProviders.tsx", "utf8")).toContain(
      "<SessionGate>{children}</SessionGate>",
    );
  });
});

describe("no sample member data", () => {
  it("starts from an empty profile", () => {
    expect(EMPTY_USER_PROFILE).toMatchObject({ name: "", height: "", weight: "", location: "", bio: "" });
  });

  it("ships no demo profile, gems or conversations in the app", () => {
    const files = execFileSync("git", ["ls-files", "app", "components", "lib", "hooks"], { encoding: "utf8" })
      .split("\n")
      .filter((f) => /\.tsx?$/.test(f) && !f.startsWith("lib/design-preview/"));
    const found = files.filter((file) => {
      let text = "";
      try {
        text = readFileSync(file, "utf8");
      } catch {
        return false; // deleted, not committed yet
      }
      return /\bDEMO_(USER|GEM)|CHAT_THREADS|isPreviewMode/.test(text);
    });
    expect(found).toEqual([]);
  });

  it("does not invent a coach message for a thread nobody has written in", async () => {
    vi.resetModules();
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminSupabaseClient: () => ({ rpc: async () => ({ data: [], error: null }) }),
    }));
    vi.doMock("@/lib/supabase/server", () => ({
      createServerSupabaseClient: async () => ({ rpc: async () => ({ data: [], error: null }) }),
    }));
    const service = await import("@/lib/services/messages.service");
    const inbox = await service.getInbox();
    expect(inbox).toHaveLength(4);
    for (const row of inbox) expect(row).toMatchObject({ preview: "", unreadCount: 0, createdAt: null });
    vi.doUnmock("@/lib/supabase/admin");
    vi.doUnmock("@/lib/supabase/server");
  });
});
