import { describe, expect, it } from "vitest";
import { splitGreeting, splitQuote } from "@/components/welcome/home/HomeBoard";

describe("home board text helpers", () => {
  it("puts the name on its own line, whichever side the language puts it", () => {
    expect(splitGreeting("Günaydın, {name}", "Deniz")).toEqual({ lead: "Günaydın", name: "Deniz" });
    expect(splitGreeting("おはよう、{name}", "Deniz")).toEqual({ lead: "おはよう", name: "Deniz" });
    expect(splitGreeting("{name}, welcome!", " Ada ")).toEqual({ lead: "welcome", name: "Ada" });
  });

  it("keeps only the greeting while the name is unknown", () => {
    expect(splitGreeting("Hoş geldin, {name}", "")).toEqual({ lead: "Hoş geldin", name: "" });
  });

  it("separates a quote from its author", () => {
    expect(splitQuote('"Günleri sayma; günleri değerli kıl." — Muhammad Ali')).toEqual({
      text: "Günleri sayma; günleri değerli kıl.",
      author: "Muhammad Ali",
    });
  });

  it("shows a line without an author as it is", () => {
    expect(splitQuote("Bugün küçük adımlar.")).toEqual({ text: "Bugün küçük adımlar.", author: null });
  });
});
