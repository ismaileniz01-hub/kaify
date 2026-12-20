/**
 * Stored safety facts must reach EVERY prompt a coach writes from: the four
 * coaches in chat (greetings included), meal and workout requests, photo
 * comments and the team meeting. Storing an allergy is worthless if the
 * coach never sees it.
 */
import { describe, expect, it, vi } from "vitest";
import { buildRuntimeContext } from "@/lib/kaios/context/builder";
import { compilePrompt } from "@/lib/kaios/compiler/prompt";
import { buildStateSummary } from "@/lib/services/chat-reply-context";
import { formatSafetyFactLines } from "@/lib/kaios/memory/safety-facts";
import { buildSynthesisMessages } from "@/lib/ai/personas";
import { councilProfileFacts, weeklySnapshot } from "@/lib/kaios/council/turns";
import { formatPhotoUserState } from "@/lib/services/analysis.service";

vi.mock("server-only", () => ({}));

const CHAT_FACTS = formatSafetyFactLines([
  ...Array.from({ length: 8 }, (_, i) => ({
    kind: "condition" as const,
    value: `${i + 1}. not: ${"doktorum şunu söyledi ".repeat(7)}`,
    createdAt: "2025-12-01T00:00:00Z",
  })),
  { kind: "allergy", value: "fıstığa alerjim var", createdAt: "2026-01-02T00:00:00Z" },
  { kind: "injury", value: "dizimde menisküs yırtığı var", createdAt: "2026-02-02T00:00:00Z" },
  { kind: "pregnancy", value: "hamileyim", createdAt: "2026-03-02T00:00:00Z" },
]);
const MUST_SEE = [
  "fıstığa alerjim var",
  "dizimde menisküs yırtığı var",
  "hamileyim",
  "kabuklu deniz ürünü",
  "astım ve tip 1 diyabet",
];

function chatState(): string {
  return buildStateSummary(
    { injury_notes: null, last_workout_summary: null, training_focus: [], motivation_style: null } as never,
    // A long fitness context pushes USER_CONTEXT over its 2000-char cap.
    `recent notes: ${"antrenman güzel geçti, ".repeat(150)}`,
    {
      safetyFactLines: CHAT_FACTS,
      allergies: "süt; kabuklu deniz ürünü",
      healthConditions: `${"x".repeat(450)} astım ve tip 1 diyabet`,
      familiarityStage: "established",
      primaryGoal: "lose_weight",
    },
  );
}

function promptText(messages: Array<{ content: string }>): string {
  return messages.map((m) => m.content).join("\n");
}

const COACHES = ["alex", "maya", "leo", "kai"] as const;
const MESSAGES = [
  "selam",
  "naber kanka",
  "akşama ne pişireyim, tarif ver",
  "bugün bacak günü, ağır squat programı yaz",
  "bu hafta nasıl gidiyorum",
];

describe("safety facts reach every chat prompt", () => {
  for (const coach of COACHES) {
    for (const message of MESSAGES) {
      it(`${coach}: "${message}"`, () => {
        const ctx = buildRuntimeContext({ coach, message, locale: "tr", userState: chatState() });
        const text = promptText(compilePrompt(ctx).messages);
        for (const fact of MUST_SEE) expect(text, fact).toContain(fact);
      });
    }
  }

  it("photo turns (meal and physique) through the chat orchestrator", () => {
    for (const coach of ["maya", "leo"] as const) {
      const ctx = buildRuntimeContext({
        coach,
        message: "fotoğrafa bak",
        locale: "tr",
        userState: chatState(),
        hasImage: true,
      });
      const text = promptText(compilePrompt(ctx).messages);
      for (const fact of MUST_SEE) expect(text, `${coach} ${fact}`).toContain(fact);
    }
  });
});

describe("photo comment prompt", () => {
  it("keeps every safety fact even past the 1200-char cap", () => {
    const state = formatPhotoUserState({
      profile: {
        allergies: "süt; kabuklu deniz ürünü",
        health_conditions: `${"x".repeat(450)} astım ve tip 1 diyabet`,
        disliked_foods: "brokoli",
      },
      primaryGoal: "lose_weight",
      snapshot: `team: ${"notlar ".repeat(300)}`,
      safetyFactLines: CHAT_FACTS,
    });
    for (const persona of ["maya", "leo"] as const) {
      const build = buildSynthesisMessages({
        persona,
        locale: "tr",
        analysis: { summary: "test" } as never,
        drift: [],
        userState: state,
      } as never);
      const text = promptText(build.messages);
      for (const fact of MUST_SEE) expect(text, `${persona} ${fact}`).toContain(fact);
    }
  });
});

describe("team meeting snapshot", () => {
  it("carries onboarding and chat safety facts", () => {
    const facts = councilProfileFacts({
      primaryGoal: "lose_weight",
      profile: {
        experience_level: "beginner",
        training_days_per_week: 3,
        activity_level: null,
        height_cm: 180,
        weight_kg: 80,
        dietary_preference: null,
        disliked_foods: null,
        allergies: "süt; kabuklu deniz ürünü",
      },
      healthConditions: `${"x".repeat(450)} astım ve tip 1 diyabet`,
      equipmentAccess: "gym",
      userGender: null,
      safetyFactLines: CHAT_FACTS,
    });
    const snapshot = weeklySnapshot({
      streak: 3,
      workouts: "1/3",
      water: 1.5,
      calories: "1500/1900",
      protein: 90,
      profile: facts,
    });
    for (const fact of MUST_SEE) expect(snapshot, fact).toContain(fact);
  });
});
