/**
 * The "add to analytics" card: full numbers on every card, kind-aware edits,
 * a stable retry key, clear errors, and the coach's own log marker.
 */
import { describe, expect, it } from "vitest";
import {
  applyConfirmationEdit,
  confirmationCardFromPending,
  normalizeConfirmationCard,
} from "@/lib/analytics/confirmation-payload";
import {
  confirmationErrorKey,
  confirmationIdempotencyKey,
  confirmationSummaryLine,
  isFinalConfirmError,
  isRetryableConfirmError,
} from "@/lib/analytics/confirmation-client";
import { parseConfirmationEdit } from "@/lib/analytics/confirmation-edit";
import {
  hideCoachLogMarkers,
  parseCoachLogMarker,
  stripCoachLogMarkers,
} from "@/lib/kaios/analytics/log-marker";
import { patchForCoachChatLog } from "@/lib/kaios/analytics/chat-log";
import { macrosForMayaFoodLogConfirm } from "@/lib/kaios/tools/dispatch";

const IDEM_KEY = /^[A-Za-z0-9._:-]{8,128}$/;

describe("card kinds and numbers", () => {
  it("a workout card carries count and burn, not meal boxes", () => {
    const card = confirmationCardFromPending("p1", {
      summary: "1 workout · 320 kcal",
      delta: { workoutsCompleted: 1, caloriesBurned: 320 },
    });
    expect(card).toMatchObject({ kind: "workout", workoutsCompleted: 1, caloriesBurned: 320 });
    expect(card.calories).toBeUndefined();
  });

  it("a water delta makes a water card", () => {
    expect(
      confirmationCardFromPending("p1", { summary: "0.5L water", delta: { waterLiters: 0.5 } }),
    ).toMatchObject({ kind: "water", waterLiters: 0.5 });
  });

  it("a meal with water stays a meal card and keeps the water", () => {
    expect(
      confirmationCardFromPending("p1", {
        summary: "650 kcal",
        meal: { calories: 650, protein: 38, carbs: 65, fat: 28 },
        delta: { waterLiters: 0.25 },
      }),
    ).toMatchObject({ kind: "meal", calories: 650, waterLiters: 0.25 });
  });

  it("reads an old card that kept only pendingId, summary and patch", () => {
    expect(
      normalizeConfirmationCard({
        pendingId: "p9",
        summary: "650 kcal",
        patch: { caloriesConsumed: 650, proteinG: 38, carbsG: 65, fatG: 28 },
      }),
    ).toMatchObject({ pendingId: "p9", kind: "meal", calories: 650, protein: 38, carbs: 65, fat: 28 });
    expect(normalizeConfirmationCard({ summary: "no id" })).toBeNull();
    expect(normalizeConfirmationCard("nope")).toBeNull();
  });
});

describe("edits by kind", () => {
  const meal = {
    summary: "650 kcal",
    meal: { calories: 650, protein: 38, carbs: 65, fat: 28 },
  };

  it("blank macros keep the estimate", () => {
    expect(applyConfirmationEdit(meal, { kind: "meal", calories: 700 }).meal).toEqual({
      calories: 700,
      protein: 38,
      carbs: 65,
      fat: 28,
    });
  });

  it("a water edit replaces the amount to add", () => {
    const next = applyConfirmationEdit(
      { summary: "0.25L water", patch: { waterLiters: 0.25 } },
      { kind: "water", waterLiters: 0.5 },
    );
    expect(next.delta).toEqual({ waterLiters: 0.5 });
    expect(next.patch).toBeUndefined();
  });

  it("a workout edit moves only the number the user changed", () => {
    const next = applyConfirmationEdit(
      { summary: "1 workout", delta: { workoutsCompleted: 1, caloriesBurned: 300 } },
      { kind: "workout", caloriesBurned: 450 },
    );
    expect(next.delta).toEqual({ workoutsCompleted: 1, caloriesBurned: 450 });
  });

  it("the server checks edits by kind", () => {
    expect(parseConfirmationEdit({ kind: "water", waterLiters: "0.5" })).toEqual({
      kind: "water",
      waterLiters: 0.5,
    });
    expect(() => parseConfirmationEdit({ kind: "water", waterLiters: 0 })).toThrow();
    expect(() => parseConfirmationEdit({ kind: "workout" })).toThrow();
    expect(parseConfirmationEdit({ kind: "workout", workoutsCompleted: 2 })).toMatchObject({
      kind: "workout",
      workoutsCompleted: 2,
    });
    expect(() => parseConfirmationEdit({ calories: 0 })).toThrow();
    expect(parseConfirmationEdit({ calories: 500, protein: "" })).toEqual({
      kind: "meal",
      calories: 500,
      protein: undefined,
      carbs: undefined,
      fat: undefined,
    });
  });
});

describe("retry key and errors", () => {
  it("the same answer gives the same valid key", () => {
    const a = confirmationIdempotencyKey("3f2a-uuid", "confirm");
    expect(a).toBe(confirmationIdempotencyKey("3f2a-uuid", "confirm"));
    expect(a).toMatch(IDEM_KEY);
    const edit = { kind: "water" as const, waterLiters: 0.5 };
    const b = confirmationIdempotencyKey("3f2a-uuid", "correct", edit);
    expect(b).toMatch(IDEM_KEY);
    expect(b).not.toBe(
      confirmationIdempotencyKey("3f2a-uuid", "correct", { kind: "water", waterLiters: 0.75 }),
    );
  });

  it("retries only when the answer never came", () => {
    expect(isRetryableConfirmError({ code: "NETWORK" })).toBe(true);
    expect(isRetryableConfirmError({ code: "CONFLICT" })).toBe(true);
    expect(isRetryableConfirmError({ code: "CONFLICT", details: { reason: "rejected" } })).toBe(false);
    expect(isRetryableConfirmError({ code: "NOT_FOUND", details: { reason: "expired" } })).toBe(false);
  });

  it("names the reason", () => {
    expect(confirmationErrorKey({ code: "NOT_FOUND", details: { reason: "expired" } })).toBe(
      "analytics.confirm.err_expired",
    );
    expect(confirmationErrorKey({ code: "FORBIDDEN" })).toBe("analytics.confirm.err_consent");
    expect(confirmationErrorKey({ code: "NETWORK" })).toBe("analytics.confirm.err_network");
    expect(confirmationErrorKey(new Error("x"))).toBe("analytics.confirm.failed");
    expect(isFinalConfirmError({ code: "NOT_FOUND", details: { reason: "missing" } })).toBe(true);
    expect(isFinalConfirmError({ code: "NETWORK" })).toBe(false);
  });

  it("builds the line from numbers, not the English summary", () => {
    const t = (key: string, p?: Record<string, string | number>) =>
      `${key.split(".").pop()}(${Object.values(p ?? {}).join(",")})`;
    const fmt = (n: number) => String(n);
    expect(
      confirmationSummaryLine(
        { pendingId: "p", summary: "x", kind: "workout", workoutsCompleted: 2, caloriesBurned: 400 },
        t,
        fmt,
      ),
    ).toBe("summary_workout_many(2) · summary_burned(400)");
    expect(
      confirmationSummaryLine({ pendingId: "p", summary: "x", kind: "water", waterLiters: 0.5 }, t, fmt),
    ).toBe("summary_water(0.5)");
    expect(confirmationSummaryLine({ pendingId: "p", summary: "fallback" }, t, fmt)).toBe("fallback");
  });
});

describe("coach log marker", () => {
  it("parses and clamps the marker", () => {
    expect(parseCoachLogMarker("Harika iş! ⟦log:workout kcal=320⟧")).toEqual({
      kind: "workout",
      workouts: 1,
      caloriesBurned: 320,
    });
    expect(parseCoachLogMarker("⟦log:workout kcal=9999 n=9⟧")).toEqual({ kind: "workout", workouts: 5, explicitCount: true });
    expect(parseCoachLogMarker("Afiyet olsun ⟦log:water l=0,5⟧")).toEqual({ kind: "water", liters: 0.5 });
    expect(parseCoachLogMarker("⟦log:water l=12⟧")).toBeNull();
    expect(parseCoachLogMarker("⟦log:meal⟧")).toEqual({ kind: "meal" });
    expect(parseCoachLogMarker("no marker")).toBeNull();
  });

  it("never shows the marker, even half-written while streaming", () => {
    expect(stripCoachLogMarkers("Gut gemacht! ⟦log:workout kcal=300⟧")).toBe("Gut gemacht!");
    expect(hideCoachLogMarkers("Gut gemacht! ⟦log:wor")).toBe("Gut gemacht!");
  });

  it("Alex's marker opens a card the regex would miss", () => {
    expect(patchForCoachChatLog("alex", "Training erledigt")).toBeNull();
    expect(
      patchForCoachChatLog("alex", "Training erledigt", {
        modelSignal: { kind: "workout", workouts: 1, caloriesBurned: 350 },
      }),
    ).toMatchObject({ tool: "logWorkout", delta: { workoutsCompleted: 1, caloriesBurned: 350 } });
  });

  it("Maya's water marker sets the amount", () => {
    expect(
      patchForCoachChatLog("maya", "ein Glas getrunken", {
        modelSignal: { kind: "water", liters: 0.25 },
      }),
    ).toMatchObject({ tool: "recordHydration", delta: { waterLiters: 0.25 } });
  });

  it("Maya's meal marker lets her macros through in any language", () => {
    const reply = "Calories: 520 Protein: 30 Carbs: 50 Fat: 18";
    expect(
      macrosForMayaFoodLogConfirm({ coach: "maya", userMessage: "Hab gerade Nudeln gehabt", assistantText: reply }),
    ).toBeNull();
    expect(
      macrosForMayaFoodLogConfirm({
        coach: "maya",
        userMessage: "Hab gerade Nudeln gehabt",
        assistantText: reply,
        modelSaysMeal: true,
      }),
    ).toMatchObject({ calories: 520, protein: 30 });
  });
});
