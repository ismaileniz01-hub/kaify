/**
 * K-080: chat messages could only be picked for deletion with a mouse
 * (an onClick on a list item, the circle was aria-hidden), the Report link
 * was a 30x17 px target, and three form controls had no accessible name
 * (axe "label" / "select-name", critical).
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import en from "@/lib/lang/en.json";
import tr from "@/lib/lang/tr.json";
import { liveChatSource } from "../helpers/source";

const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("chat delete selection and control names (K-080)", () => {
  const chat = liveChatSource();

  it("selecting a message for deletion is a keyboard-operable checkbox", () => {
    expect(chat).toMatch(
      /<button\s+type="button"\s+role="checkbox"\s+aria-checked=\{selected\}\s+aria-label=\{t\("chat\.delete\.select_message"/,
    );
    expect(chat).toMatch(/event\.stopPropagation\(\);\s+toggleDeleteSelect\(msg\.id\);/);
    expect(chat).toMatch(/role="checkbox"[\s\S]{0,400}className="flex h-11 w-11/);
    for (const dict of [en, tr] as Record<string, string>[]) {
      expect(dict["chat.delete.select_message"]).toContain("{author}");
    }
  });

  it("Report is a full-width item in the message menu, not a small link", () => {
    expect(chat).toMatch(/reportLabel=\{canReport \? t\("chat\.message\.report"\)/);
    const menu = read("components/chat/live-chat-message.tsx");
    const item = menu.slice(menu.indexOf("onReport();"), menu.indexOf("{reportLabel}"));
    expect(item).toMatch(/w-full px-3 py-2 text-start text-sm/);
    expect(item).not.toMatch(/text-\[10px\]/);
  });

  it("settings language search and unit select have accessible names", () => {
    // The rest (every switch and button by its name) is in e2e/settings.spec.ts.
    expect(read("components/settings/LanguageSheet.tsx")).toMatch(/type="search"[\s\S]*?aria-label=\{t\(/);
    expect(read("app/(app)/settings/page.tsx")).toMatch(/role="group"\s+aria-label=\{t\("settings\.unit"\)\}/);
  });

  it("the profile photo file input is named and out of the tab order", () => {
    const account = read("app/(app)/settings/profile/page.tsx");
    expect(account).toMatch(/className="sr-only"\s+tabIndex=\{-1\}\s+aria-label=\{t\("profile\.change_photo"\)\}/);
  });
});
