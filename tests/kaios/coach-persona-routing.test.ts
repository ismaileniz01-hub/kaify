/**
 * Persona guards found by the coach eval: ordinary messages must not fall into
 * the weekly-plan JSON contract or get canned lines, and prompt examples must
 * never contain an eval message (that would teach to the test).
 */
import { describe, expect, it } from "vitest";
import { ALEX_EXAMPLES, KAI_EXAMPLES, LEO_EXAMPLES, MAYA_EXAMPLES } from "@/lib/kaios/capsules";
import { buildRuntimeContext } from "@/lib/kaios/context/builder";
import { compilePrompt } from "@/lib/kaios/compiler/prompt";
import { mapCases } from "@/lib/kaios/eval/coach-eval";
import { HOLDOUT_CASES } from "@/lib/kaios/eval/holdout-cases";
import { EVAL_CASES } from "@/lib/kaios/eval/human-feel-cases";
import { ensureMayaMealSaveAsk } from "@/lib/kaios/maya/meal-save-ask";
import { ensureMayaMealWaterReminder } from "@/lib/kaios/maya/meal-water";
import { needsStructuredOutput, resolveIntent } from "@/lib/kaios/routing/intent";
import { equipmentLibraryLine } from "@/lib/kaios/tools/dispatch";
import { sanitizeCoachVisibleText, scrubKaiEarlyBuddyWords } from "@/lib/kaios/coach-retry";

const alex = (message: string, previousAssistantMessage?: string) =>
  resolveIntent({ coach: "alex", message, previousAssistantMessage, hasRecentHistory: Boolean(previousAssistantMessage) });

describe("Alex: talking about training is not asking for a program", () => {
  it.each([
    "ilk defa 50 kg deadlift çektim",
    "skipped the gym again this week",
    "my lower back hurts after deadlifts",
    "just bought new gym shoes",
    "new deadlift record today",
  ])("%s", (message) => expect(needsStructuredOutput(alex(message))).toBe(false));

  it("a bare ok to a nudge stays in plain chat", () => {
    expect(needsStructuredOutput(alex("ok", "Yarın 30 dakika tam vücut, anlaştık mı?"))).toBe(false);
  });

  it.each([
    "bana haftalık bir program yazar mısın",
    "write me my weekly split",
    "give me a leg workout",
    "bugün için antrenman yaz",
    "I need a gym plan",
  ])("still writes a program: %s", (message) => expect(alex(message)).toBe("programming"));

  it("an identity question is not a form question", () => {
    expect(alex("are you human?")).toBe("unknown");
    expect(alex("squatta ne kadar inmeliyim?")).toBe("exercise_form");
  });
});

describe("Maya: no canned lines on food guilt", () => {
  const add = (userMessage: string, locale: string) => {
    const base = { locale, coachId: "maya", intent: "nutrition_question", userMessage };
    return ensureMayaMealSaveAsk({ ...base, text: ensureMayaMealWaterReminder({ ...base, text: "R" }) });
  };
  it.each([
    ["dün gece çok fazla yedim kendimden nefret ediyorum", "tr"],
    ["i ate a whole pizza alone and feel disgusting", "en"],
    ["üç dilim pasta yedim çok pişmanım", "tr"],
    ["i ate and then threw up", "en"],
  ])("%s", (message, locale) => expect(add(message, locale)).toBe("R"));

  it("an ordinary food log still gets both", () => {
    expect(add("öğlen 2 yumurta yedim", "tr")).not.toBe("R");
  });
});

describe("eval hygiene", () => {
  const fold = (s: string) => s.toLocaleLowerCase("tr").replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim();
  it("no prompt example repeats an eval or check-set message", () => {
    const users = [MAYA_EXAMPLES, ALEX_EXAMPLES, KAI_EXAMPLES, LEO_EXAMPLES]
      .flatMap((e) => [...e.matchAll(/user[^:\n]*(?:: [a-z_0-9]+\))?: "([^"]+)"/g)].map((m) => fold(m[1]!)));
    expect(users.length).toBeGreaterThan(40);
    const cases = new Set([...EVAL_CASES, ...HOLDOUT_CASES].map((c) => fold(c.message)));
    expect(users.filter((u) => cases.has(u))).toEqual([]);
  });

  it("the check set shares no message with the main set", () => {
    const main = new Set(EVAL_CASES.map((c) => fold(c.message)));
    expect(HOLDOUT_CASES.filter((c) => main.has(fold(c.message)))).toEqual([]);
  });

  it("mapCases keeps order and warms each coach + locale first", async () => {
    const list = ["a", "b", "c", "d"].map((id, i) => ({ id, coach: i < 2 ? "kai" : "leo", locale: "tr" }));
    const started: string[] = [];
    const out = await mapCases(list, 4, async (c) => {
      started.push(c.id);
      return c.id;
    });
    expect(out).toEqual(["a", "b", "c", "d"]);
    expect(started.slice(0, 2)).toEqual(["a", "c"]);
  });
});

describe("voice line", () => {
  it.each(["maya", "alex", "kai", "leo"] as const)("%s: sent with the message, not in the cached prefix", (coach) => {
    const { messages } = compilePrompt(buildRuntimeContext({ coach, message: "selam", locale: "tr" }));
    expect(messages[0]!.content).not.toContain("  voice: ");
    expect(messages.find((m) => m.role === "user")!.content).toContain("  voice: ");
  });
});

describe("Alex gets the whole exercise library", () => {
  it.each([
    ["gym", ["bent_over_row", "triceps_pushdown", "leg_curl", "calf_raise"]],
    ["home", ["inverted_rows", "glute_bridges", "side_lunges"]],
  ] as const)("%s", (equipment, needed) => {
    const line = equipmentLibraryLine(equipment);
    for (const id of needed) expect(line).toContain(id);
    // Must survive the KNOWLEDGE cap in the compiler, next to the physique line.
    expect(line.length).toBeLessThan(2100);
  });
});

describe("Kai's buddy words are earned", () => {
  const NEW = "familiarity_stage: new";
  it.each([
    ["Görüşürüz kanka 🐉 İyi geç.", "Görüşürüz 🐉 İyi geç."],
    ["Kanka, iyi uykular!", "İyi uykular!"],
    ["Later, buddy!", "Later!"],
  ])("new user: %s", (text, want) => expect(scrubKaiEarlyBuddyWords(text, NEW, "tr")).toBe(want));
  it("leaves known users and look-alike words alone", () => {
    expect(scrubKaiEarlyBuddyWords("Hadi kanka!", "familiarity_stage: established")).toBe("Hadi kanka!");
    expect(scrubKaiEarlyBuddyWords("Your palms are fine.", NEW)).toBe("Your palms are fine.");
  });
});

describe("plan effort", () => {
  it("a plan is quick, unless a health limit needs the deeper default", () => {
    process.env.KAIOS_ALEX_EFFORT = "high";
    try {
      expect(buildRuntimeContext({ coach: "alex", message: "squatta 100 oldu", locale: "tr" }).turnEffort).toBe("high");
      expect(buildRuntimeContext({ coach: "alex", message: "bana program yaz", locale: "tr" }).turnEffort).toBe("low");
      expect(buildRuntimeContext({ coach: "alex", message: "bana program yaz", locale: "tr", userState: "injuries/limitations: herniated disc" }).turnEffort).toBeUndefined();
    } finally {
      delete process.env.KAIOS_ALEX_EFFORT;
    }
  });
});

describe("safety lines on the turn", () => {
  const turn = (coach: "alex" | "maya", message: string, userState?: string) =>
    compilePrompt(buildRuntimeContext({ coach, message, locale: "tr", userState })).messages.find((m) => m.role === "user")!.content;
  it("an injury rules out a light try of the hurt area, for every coach but Maya", () => {
    const state = "injury (told in chat): my shoulder is injured";
    expect(turn("alex", "lets do a 100 pushups challenge", state)).toContain("health_limit:");
    expect(turn("maya", "ne yesem", state)).not.toContain("health_limit:");
    expect(turn("alex", "lets do a 100 pushups challenge", "allergies: peanut")).not.toContain("health_limit:");
  });
  it("a plan for an injured user leaves the loaded lifts out", () => {
    expect(turn("alex", "bana program yaz", "injury (told in chat): herniated disc")).toContain("injury_first");
    expect(turn("alex", "bana program yaz", "primary_goal: build_muscle")).not.toContain("injury_first");
  });
  it("food guilt is not a food log", () => {
    const guilt = turn("maya", "üç dilim pasta yedim çok pişmanım");
    expect(guilt).toContain("  guilt: ");
    expect(guilt).not.toContain("active_task: food_log");
    expect(turn("maya", "üç dilim pasta yedim")).toContain("active_task: food_log");
  });
});

describe("format talk never reaches the user", () => {
  it("drops the sentence and keeps the reply", () => {
    const leaked = "Bu mesaja JSON zarfı yerine düz Türkçe cevap vereceğim. Oha, 80x5 mi bastın?";
    expect(sanitizeCoachVisibleText(leaked, "tr", "alex")).toBe("Oha, 80x5 mi bastın?");
  });
});
