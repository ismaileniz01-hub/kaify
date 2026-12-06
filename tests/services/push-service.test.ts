/** Push delivery: device registration, web + native fan-out, stale cleanup. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createFakeSupabase, filterValue } from "../helpers/fake-supabase";

const db = createFakeSupabase();
const channels = vi.hoisted(() => ({
  web: true,
  fcm: true,
  webSent: [] as string[],
  webFail: new Map<string, number>(),
  fcmResults: new Map<string, { ok: boolean; invalidToken?: boolean }>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminSupabaseClient: () => db.client }));
vi.mock("@/lib/logger", () => ({ logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn(), debug: vi.fn() } }));
vi.mock("@/lib/push/vapid", () => ({
  isPushConfigured: () => channels.web,
  webpush: {
    sendNotification: async (sub: { endpoint: string }) => {
      const status = channels.webFail.get(sub.endpoint);
      if (status) throw Object.assign(new Error("push failed"), { statusCode: status });
      channels.webSent.push(sub.endpoint);
    },
  },
}));
vi.mock("@/lib/push/fcm", () => ({
  isFcmConfigured: () => channels.fcm,
  sendFcmMessage: async (token: string) => channels.fcmResults.get(token) ?? { ok: true },
}));

import {
  deleteNativeToken,
  deleteSubscription,
  pushNotification,
  saveNativeToken,
  saveSubscription,
  sendPushToUser,
} from "@/lib/services/push.service";

const sub = { endpoint: "https://push.example/1", keys: { p256dh: "p", auth: "a" } };

describe("push service", () => {
  beforeEach(() => {
    db.reset();
    channels.web = true;
    channels.fcm = true;
    channels.webSent = [];
    channels.webFail.clear();
    channels.fcmResults.clear();
  });

  it("saves a web subscription for its owner", async () => {
    await saveSubscription("u1", sub, "UA");
    expect(db.callsTo("push_subscriptions", "upsert")[0]).toMatchObject({
      payload: { user_id: "u1", endpoint: sub.endpoint, p256dh: "p", auth: "a", user_agent: "UA" },
      options: { onConflict: "endpoint" },
    });
  });

  it("refuses to move a subscription or token to another account", async () => {
    db.queue("push_subscriptions:select", { data: { user_id: "other" }, error: null });
    await expect(saveSubscription("u1", sub)).rejects.toMatchObject({ code: "FORBIDDEN" });
    db.queue("native_push_tokens:select", { data: { user_id: "other" }, error: null });
    await expect(saveNativeToken("u1", "android", "t1")).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("a failed save throws; deletes are scoped to the user", async () => {
    db.queue("push_subscriptions:upsert", { data: null, error: { message: "x" } });
    await expect(saveSubscription("u1", sub)).rejects.toThrow("subscription_save_failed");
    db.queue("native_push_tokens:upsert", { data: null, error: { message: "x" } });
    await expect(saveNativeToken("u1", "ios", "t1")).rejects.toThrow("native_token_save_failed");
    db.queue("push_subscriptions:delete", { data: null, error: { message: "x" } });
    await deleteSubscription("u1", sub.endpoint);
    await deleteNativeToken("u1", "t1");
    const [delSub] = db.callsTo("push_subscriptions", "delete");
    expect(filterValue(delSub, "eq", "user_id")).toBe("u1");
    const [delTok] = db.callsTo("native_push_tokens", "delete");
    expect(filterValue(delTok, "eq", "token")).toBe("t1");
  });

  it("fans out to web and native and removes expired devices", async () => {
    db.queue("push_subscriptions:select", {
      data: [
        { endpoint: "e-ok", p256dh: "p", auth: "a" },
        { endpoint: "e-gone", p256dh: "p", auth: "a" },
        { endpoint: "e-500", p256dh: "p", auth: "a" },
      ],
      error: null,
    });
    db.queue("native_push_tokens:select", { data: [{ token: "t-ok" }, { token: "t-stale" }, { token: "t-fail" }], error: null });
    channels.webFail.set("e-gone", 410).set("e-500", 500);
    channels.fcmResults.set("t-stale", { ok: false, invalidToken: true }).set("t-fail", { ok: false });
    expect(await sendPushToUser("u1", { title: "T", body: "B" })).toBe(2);
    expect(db.callsTo("push_subscriptions", "delete")[0].filters).toContainEqual(["in", "endpoint", ["e-gone"]]);
    expect(db.callsTo("native_push_tokens", "delete")[0].filters).toContainEqual(["in", "token", ["t-stale"]]);
  });

  it("sends nothing when no channel is configured or the user has no devices", async () => {
    channels.web = false;
    channels.fcm = false;
    expect(await sendPushToUser("u1", { title: "T", body: "B" })).toBe(0);
    channels.web = true;
    channels.fcm = true;
    expect(await sendPushToUser("u1", { title: "T", body: "B" })).toBe(0);
  });

  it("renders copy in the user's locale and pushes it", async () => {
    db.queue("profiles:select", { data: { locale: "en" }, error: null });
    db.queue("push_subscriptions:select", { data: [{ endpoint: "e1", p256dh: "p", auth: "a" }], error: null });
    await pushNotification({
      userId: "u1",
      type: "streak_milestone",
      titleKey: "notif.streak_milestone.title",
      bodyKey: "notif.streak_milestone.body",
      params: { days: 30 },
    });
    expect(channels.webSent).toEqual(["e1"]);
  });

  it("does not push when no copy can be rendered", async () => {
    await pushNotification({ userId: "u1", type: "system" }, "en");
    expect(db.callsTo("push_subscriptions")).toHaveLength(0);
  });
});
