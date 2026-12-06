/**
 * Every notification is created with full dictionary keys
 * (titleKey "notif.x.title", bodyKey "notif.x.body"), but push copy looked up
 * "<titleKey>.title" and ignored bodyKey, so it found nothing and returned
 * null: streak, level-up, reminder, summary and support-reply pushes were
 * never sent (in-app notifications were fine).
 */
import { describe, expect, it } from "vitest";
import { renderPushCopy } from "@/lib/push/messages";

describe("push copy from the keys callers actually pass", () => {
  it.each([
    ["notif.streak_milestone", { days: 30 }, "30-day streak!"],
    ["notif.kai_level_up", { level: 2 }, null],
    ["notif.streak_risk", { streak: 12 }, null],
    ["notif.water_reminder", {}, null],
    ["notif.weekly_summary", {}, null],
    ["notif.support_reply", {}, null],
  ])("%s keys render a push", async (base, params, title) => {
    const copy = await renderPushCopy({
      titleKey: `${base}.title`,
      bodyKey: `${base}.body`,
      params,
      locale: "en",
    });
    expect(copy).not.toBeNull();
    expect(copy!.title.length).toBeGreaterThan(0);
    expect(copy!.body.length).toBeGreaterThan(0);
    expect(copy!.title).not.toContain("notif.");
    if (title) expect(copy!.title).toBe(title);
  });

  it("renders in the user's language", async () => {
    const copy = await renderPushCopy({
      titleKey: "notif.streak_risk.title",
      bodyKey: "notif.streak_risk.body",
      params: { streak: 12 },
      locale: "tr",
    });
    expect(copy?.title).not.toBe("Your streak is at risk!");
    expect(copy?.body).toContain("12");
  });

  it("an unknown key still falls back to free text", async () => {
    expect(
      await renderPushCopy({ titleKey: "notif.nope.title", bodyKey: "notif.nope.body", title: "T", body: "B", locale: "en" }),
    ).toEqual({ title: "T", body: "B" });
  });
});
