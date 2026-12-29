/** English texts on a page that is mirrored for Arabic, Hebrew, Persian or Urdu. */
import { beforeAll, describe, expect, it } from "vitest";
import { keepLeftToRight } from "@/lib/i18n/text-direction";
import { findText, loadTexts, registerTexts } from "@/lib/i18n/text-sources";

const EN = { greeting: "Hello.", photos: "{n} meal photos a day", name: "Kai", count: "{n} / {total}" };
const AR = { greeting: "مرحباً.", photos: "{n} meal photos a day", name: "Kai", count: "{n} / {total}" };

beforeAll(async () => {
  registerTexts("app", EN, async (code) => (code === "ar" ? AR : {}));
  await loadTexts("ar");
  await loadTexts("de");
});

describe("English texts on a right-to-left page", () => {
  it("keep their own order, with invisible marks around them", () => {
    expect(findText("ar", "photos")).toBe("\u2066{n} meal photos a day\u2069");
    expect(findText("ar", "name")).toBe("\u2066Kai\u2069");
  });

  it("leave translated texts, numbers and every other language alone", () => {
    expect(findText("ar", "greeting")).toBe("مرحباً.");
    expect(findText("de", "photos")).toBe("{n} meal photos a day");
    expect(findText("en", "photos")).toBe("{n} meal photos a day");
    expect(findText("ar", "count")).toBe("{n} / {total}");
    expect(findText("ar", "nobody.knows")).toBeUndefined();
  });

  it("mark every line of a longer text, because a line break ends the effect", () => {
    expect(keepLeftToRight("One.\n\nTwo.")).toBe("\u2066One.\u2069\n\n\u2066Two.\u2069");
  });
});
