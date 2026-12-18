/**
 * A typed answer to the analytics card: "evet" in any language saves, "hayır"
 * closes it, a question with "evet" in it does neither, and the old card in
 * the chat stops asking.
 */
import { describe, expect, it } from "vitest";
import { looksLikeChatNo, looksLikeChatYes } from "@/lib/kaios/analytics/chat-log";
import { parseCoachLogMarker } from "@/lib/kaios/analytics/log-marker";
import {
  cardPendingIdOf,
  confirmationCardFromPending,
  mergeConfirmationStamp,
} from "@/lib/analytics/confirmation-payload";

describe("typed yes and no", () => {
  it.each(["evet", "Evet kaydet", "evet, ekle lütfen", "Sí, guárdalo", "ja bitte", "да", "ok 👍", "save it"])(
    "%s is a yes",
    (text) => {
      expect(looksLikeChatYes(text)).toBe(true);
    },
  );

  it.each(["evet ama yarın", "no", "yes but 500 kcal", "bugün ne yesem"])("%s is not a yes", (text) => {
    expect(looksLikeChatYes(text)).toBe(false);
  });

  it.each(["hayır", "hayir", "gerek yok", "kaydetme", "no thanks", "nein", "нет"])("%s is a no", (text) => {
    expect(looksLikeChatNo(text)).toBe(true);
  });

  it("a meal description is not a no", () => {
    expect(looksLikeChatNo("öğlen tavuk pilav yedim")).toBe(false);
  });

  it("the coach's own answer marker reads in any language", () => {
    expect(parseCoachLogMarker("Tamam ⟦log:yes⟧")).toEqual({ kind: "answer", yes: true });
    expect(parseCoachLogMarker("Peki ⟦log:no⟧")).toEqual({ kind: "answer", yes: false });
  });
});

describe("the old card stops asking", () => {
  it("a saved card is built as saved", () => {
    const card = confirmationCardFromPending("p-1", { summary: "Meal", meal: { calories: 400, protein: 20, carbs: 40, fat: 10 } }, undefined, "confirmed");
    expect(card.status).toBe("confirmed");
    const open = confirmationCardFromPending("p-2", { summary: "Meal", meal: { calories: 400, protein: 20, carbs: 40, fat: 10 } });
    expect(open.status).toBeUndefined();
  });

  it("finds the card on a message and stamps the answer", () => {
    const payload = { confirmation: { pendingId: "p-1", summary: "Meal" } };
    expect(cardPendingIdOf(payload)).toBe("p-1");
    expect(cardPendingIdOf({})).toBeNull();
    expect(cardPendingIdOf(null)).toBeNull();
    const stamped = mergeConfirmationStamp(payload, "rejected") as {
      saved: boolean;
      confirmation: { status: string; pendingId: string };
    };
    expect(stamped.saved).toBe(false);
    expect(stamped.confirmation).toEqual({ pendingId: "p-1", summary: "Meal", status: "rejected" });
  });
});
