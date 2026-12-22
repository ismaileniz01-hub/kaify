import { describe, expect, it } from "vitest";
import { buildRuntimeContext, coachTurnEffort } from "@/lib/kaios/context/builder";
import { compilePrompt, splitStableUserState } from "@/lib/kaios/compiler/prompt";
import { scrubModelOutput } from "@/lib/ai/prompt-safety";

const STATE = [
  "primary_goal: lose_weight",
  "weight_kg: 82",
  "allergies: peanuts",
  "injuries/limitations: left knee",
  "calorie_goal: 2100",
  "calories_today: 900/2100",
  "water_today_l: 0.8/2.5",
].join("; ");

function compile(coach: "alex" | "maya" | "leo" | "kai", userState = STATE, message = "bugün ne yapalım?") {
  return compilePrompt(
    buildRuntimeContext({
      coach,
      message,
      locale: "tr",
      userState,
      conversationTurns: [
        { role: "user", content: "dün antrenman yaptım" },
        { role: "assistant", content: "Harika, nasıldı?" },
      ],
    }),
  );
}

describe("compact coach prompt", () => {
  it("keeps stable USER_CONTEXT and safety lines in the cached per-user block", () => {
    const { messages } = compile("maya");
    const userBlock = messages[1]!;
    expect(userBlock.role).toBe("system");
    expect(userBlock.cacheBreakpoint).toBe(true);
    expect(userBlock.content).toContain("allergies: peanuts");
    expect(userBlock.content).toContain("injuries/limitations: left knee");
    expect(userBlock.content).toContain("primary_goal: lose_weight");
    expect(userBlock.content).toContain("calorie_goal: 2100");
    expect(userBlock.content).not.toContain("calories_today");

    const last = messages[messages.length - 1]!;
    expect(last.role).toBe("system");
    expect(last.content).toContain("calories_today: 900/2100");
    expect(last.content).toContain("water_today_l: 0.8/2.5");
    expect(last.content).not.toContain("allergies");
  });

  it("never loses a safety line, whatever its label", () => {
    const { stable } = splitStableUserState(
      "streak: 4; peanut allergy (told in chat); medication: insulin; calories_today: 300",
    );
    expect(stable).toContain("peanut allergy (told in chat)");
    expect(stable).toContain("medication: insulin");
    expect(stable).not.toContain("streak");
  });

  it("puts the full language rules in the prefix and a one-line reminder on the turn", () => {
    const { messages } = compile("kai");
    expect(messages[0]!.content).toContain("REPLY LANGUAGE");
    const turn = messages.find((m) => m.role === "user" && m.content.includes("kaios.turn"))!;
    expect(turn.content).toContain("Reply only in Turkish (tr).");
    expect(turn.content).not.toContain("REPLY LANGUAGE");
  });

  it("fences history with short tags that are scrubbed if echoed", () => {
    const { messages } = compile("alex");
    const blob = messages.map((m) => m.content).join("\n");
    expect(blob).toMatch(/<<<BEGIN_U_[0-9a-f]{8}>>>/);
    expect(blob).toMatch(/<<<BEGIN_A_[0-9a-f]{8}>>>/);
    expect(scrubModelOutput("<<<BEGIN_A_1a2b3c4d>>>\nSelam")).not.toContain("BEGIN_A_");
  });

  it("keeps the shared prefix identical across users of the same coach and locale", () => {
    const a = compile("kai", STATE).messages[0]!.content;
    const b = compile("kai", "primary_goal: build_muscle; user_age_band: under_18").messages[0]!.content;
    expect(a).toBe(b);
  });
});

describe("per-coach chat effort", () => {
  it("Kai and Leo low, Alex and Maya on the default", () => {
    expect(coachTurnEffort("kai")).toBe("low");
    expect(coachTurnEffort("leo")).toBe("low");
    expect(coachTurnEffort("alex")).toBeUndefined();
    expect(coachTurnEffort("maya")).toBeUndefined();
  });

  it("under 18: Alex low, Leo default, Kai low, Maya default", () => {
    const u18 = "user_age_band: under_18";
    expect(coachTurnEffort("alex", u18)).toBe("low");
    expect(coachTurnEffort("leo", u18)).toBeUndefined();
    expect(coachTurnEffort("kai", u18)).toBe("low");
    expect(coachTurnEffort("maya", u18)).toBeUndefined();
  });

  it("an env knob overrides one coach for A/B runs", () => {
    process.env.KAIOS_KAI_EFFORT = "medium";
    process.env.KAIOS_MAYA_EFFORT = "low";
    try {
      expect(coachTurnEffort("kai")).toBeUndefined();
      expect(coachTurnEffort("maya")).toBe("low");
    } finally {
      delete process.env.KAIOS_KAI_EFFORT;
      delete process.env.KAIOS_MAYA_EFFORT;
    }
  });

  it("sends the effort on the turn message, after the cached history", () => {
    const kai = compile("kai").messages;
    expect(kai[kai.length - 1]!.effort).toBe("low");
    const alex = compile("alex").messages;
    expect(alex[alex.length - 1]!.effort).toBeUndefined();
  });
});
