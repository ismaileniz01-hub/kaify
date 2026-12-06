/**
 * K-100: year 0001 passed the age check; "2 bardak" logged 0.25 L; beer
 * after a water reminder was counted as water.
 */
import { describe, expect, it } from "vitest";
import { meetsMinimumAge } from "@/lib/compliance/age";
import { parseHydrationLiters } from "@/lib/kaios/analytics/chat-log";
import { signupBasicsSchema } from "@/lib/validations/signup-basics.schema";

describe("birth date sanity (K-100)", () => {
  it("rejects impossible ages and calendar days", () => {
    expect(meetsMinimumAge("0001-01-01")).toBe(false);
    expect(meetsMinimumAge("1890-06-01")).toBe(false);
    expect(meetsMinimumAge("1990-02-31")).toBe(false);
    expect(meetsMinimumAge("1990-02-28")).toBe(true);
  });

  it("the signup schema refuses year 0001", () => {
    const base = { displayName: "A", countryCode: "TR", locale: "tr" };
    expect(signupBasicsSchema.safeParse({ ...base, birthDate: "0001-01-01" }).success).toBe(false);
    expect(signupBasicsSchema.safeParse({ ...base, birthDate: "1995-05-05" }).success).toBe(true);
  });
});

describe("water parsing (K-100)", () => {
  it("counts glasses", () => {
    expect(parseHydrationLiters("2 bardak su içtim")).toBe(0.5);
    expect(parseHydrationLiters("iki bardak su içtim")).toBe(0.5);
    expect(parseHydrationLiters("üç bardak su içtim")).toBe(0.75);
    expect(parseHydrationLiters("I drank three glasses of water")).toBe(0.75);
    expect(parseHydrationLiters("bir bardak su içtim")).toBe(0.25);
    expect(parseHydrationLiters("I drank a glass of water")).toBe(0.25);
  });

  it("other drinks are not water, even after a water reminder", () => {
    const nudge = "Öğünden sonra bir bardak su içmeyi unutma.";
    expect(parseHydrationLiters("bira içtim", nudge)).toBeNull();
    expect(parseHydrationLiters("I had a beer", "Don't forget a glass of water.")).toBeNull();
    expect(parseHydrationLiters("500 ml kola içtim")).toBeNull();
    expect(parseHydrationLiters("2 bardak çay içtim")).toBeNull();
    expect(parseHydrationLiters("meyve suyu içtim", nudge)).toBeNull();
  });

  it("still logs water", () => {
    expect(parseHydrationLiters("500 ml su içtim")).toBe(0.5);
    expect(parseHydrationLiters("1,5 litre su içtim")).toBe(1.5);
    expect(parseHydrationLiters("evet", "Bir bardak su içtin mi?")).toBe(0.25);
    // Turkish "soda" is sparkling mineral water.
    expect(parseHydrationLiters("bir soda içtim", "Bir bardak su içtin mi?")).toBe(0.25);
  });
});
