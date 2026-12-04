/** K-025: "1.250 kcal" (Turkish/European thousands) was logged as 1 kcal. */
import { describe, expect, it } from "vitest";
import {
  extractMealMacrosFromCoachText,
  extractMealMacrosFromRecord,
} from "@/lib/kaios/nutrition/parse-macros";

describe("macro parsing with thousands separators (K-025)", () => {
  it.each([
    ["Toplam: 1.250 kcal, protein 45 g, karbonhidrat 150 g, yağ 40 g", 1250],
    ["Total: 1,250 kcal, protein 45 g, carbs 150 g, fat 40 g", 1250],
    ["Toplam yaklaşık 1.100-1.300 kcal, protein 45 g, karbonhidrat 150 g, yağ 40 g", 1200],
    ["Kalori: 2.050 · protein: 120 g · karbonhidrat: 230 g · yağ: 70 g", 2050],
  ])("%s", (text, kcal) => {
    expect(extractMealMacrosFromCoachText(text)?.calories).toBe(kcal);
  });

  it("keeps decimal commas and points as decimals", () => {
    const m = extractMealMacrosFromCoachText("Toplam: 450 kcal, protein 32,5 g, karbonhidrat 40.5 g, yağ 12,25 g");
    expect(m).toEqual({ calories: 450, protein: 33, carbs: 41, fat: 12 });
  });

  it("reads thousands in structured records too", () => {
    expect(extractMealMacrosFromRecord({ calories: "1.250", protein: "45", carbs: "150", fat: "40" })?.calories).toBe(1250);
  });
});

describe("K-025 variant: hydration amounts", () => {
  it("reads 1.500 ml / 1,500 ml as 1.5 L, not 0", async () => {
    const { parseHydrationLiters } = await import("@/lib/kaios/analytics/chat-log");
    expect(parseHydrationLiters("1.500 ml su içtim")).toBe(1.5);
    expect(parseHydrationLiters("I drank 1,500 ml of water")).toBe(1.5);
    expect(parseHydrationLiters("1,5 litre su içtim")).toBe(1.5);
    expect(parseHydrationLiters("500 ml su içtim")).toBe(0.5);
  });
});
