import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { notificationPath } from "@/lib/notifications/path";

describe("notificationPath", () => {
  it("opens the page a notification is about", () => {
    expect(notificationPath("notif.streak_risk.title")).toBe("/streak");
    expect(notificationPath("notif.support_reply.title")).toBe("/settings/contact");
  });

  it("opens home for the rest", () => {
    for (const key of [null, undefined, "", "notif.water_reminder.title"]) {
      expect(notificationPath(key)).toBe("/welcome");
    }
  });

  it("leads only to pages that exist", () => {
    for (const key of ["streak_risk", "weekly_summary", "support_reply", "support_new"]) {
      const path = notificationPath(`notif.${key}.title`);
      expect(existsSync(join(process.cwd(), "app/(app)", path, "page.tsx"))).toBe(true);
    }
  });
});
