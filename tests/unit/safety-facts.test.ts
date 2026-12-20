import { describe, expect, it, vi } from "vitest";
import {
  extractSafetyFacts,
  formatSafetyFactLines,
  safetyValueForPrompt,
} from "@/lib/kaios/memory/safety-facts";
import {
  prioritizeTrustedUserState,
  splitSafetyAndGeneralState,
} from "@/lib/kaios/context/safety-state";
import { formatTrustedProfileContext } from "@/lib/ai/chat-context";
import { buildStateSummary } from "@/lib/services/chat-reply-context";
import { safetyFactFromMemoryKey } from "@/lib/services/safety-facts-backfill.service";
import { saveSafetyFacts } from "@/lib/services/safety-facts.service";

vi.mock("server-only", () => ({}));

const kinds = (message: string) => extractSafetyFacts(message).map((f) => f.kind);

describe("extractSafetyFacts", () => {
  it.each([
    ["Fıstığa alerjim var, dikkat et", "allergy"],
    ["I'm allergic to shellfish.", "allergy"],
    ["I have a severe peanut allergy", "allergy"],
    ["Laktoz intoleransım var", "intolerance"],
    ["I'm lactose intolerant", "intolerance"],
    ["Çölyak hastasıyım", "intolerance"],
    ["Dizim çok ağrıyor bugün", "injury"],
    ["Geçen yıl menisküs ameliyatı oldum", "injury"],
    ["I tore my ACL last year", "injury"],
    ["Bel fıtığım var", "injury"],
    ["Şeker hastasıyım", "condition"],
    ["I have type 1 diabetes", "condition"],
    ["Tansiyonum yüksek", "condition"],
    ["Kan sulandırıcı kullanıyorum", "medication"],
    ["I'm on insulin", "medication"],
    ["Hamileyim, 12 haftalık", "pregnancy"],
    ["I'm 20 weeks pregnant", "pregnancy"],
    ["Veganım", "diet_restriction"],
    ["Domuz eti yemem", "diet_restriction"],
    ["I don't eat pork", "diet_restriction"],
  ])("finds %s as %s", (message, kind) => {
    expect(kinds(message)).toContain(kind);
  });

  it.each([
    "Alerjim yok",
    "I have no allergies",
    "Alerji nedir?",
    "vegan tarif önerir misin",
    "Bugün çok güzel bir antrenman yaptım",
    "Hamile değilim",
  ])("ignores %s", (message) => {
    expect(extractSafetyFacts(message)).toEqual([]);
  });

  it("keeps the user's own sentence, not a keyword", () => {
    const [fact] = extractSafetyFacts("Kiviye ve fıstığa alerjim var");
    expect(fact).toEqual({ kind: "allergy", value: "Kiviye ve fıstığa alerjim var" });
  });

  it.each([
    ["Fıstığa alerjim var, sakatlığım yok.", "allergy", "injury"],
    ["No allergies but my knee hurts when I squat.", "injury", "allergy"],
    ["I'm allergic to peanuts and I'm not pregnant.", "allergy", "pregnancy"],
    ["I have no health issues, but I'm allergic to shellfish", "allergy", "condition"],
  ])("a denial in %s drops only its own clause", (message, kept, denied) => {
    expect(kinds(message)).toContain(kept);
    expect(kinds(message)).not.toContain(denied);
  });

  it("finds several kinds in one message", () => {
    expect(kinds("Fıstığa alerjim var. Ayrıca dizim ağrıyor.")).toEqual(["allergy", "injury"]);
  });
});

describe("safety lines reach the prompt", () => {
  it("formats every kind under a label the safety split keeps", () => {
    const lines = formatSafetyFactLines([
      { kind: "allergy", value: "fıstığa alerjim var" },
      { kind: "intolerance", value: "laktoz intoleransım var" },
      { kind: "injury", value: "dizim ağrıyor" },
      { kind: "condition", value: "şeker hastasıyım" },
      { kind: "medication", value: "insülin kullanıyorum" },
      { kind: "pregnancy", value: "hamileyim" },
      { kind: "diet_restriction", value: "veganım" },
    ]);
    expect(lines).toHaveLength(7);
    for (const line of lines) {
      const split = splitSafetyAndGeneralState(line);
      expect(split.safetyState, line).toBe(line);
    }
  });

  it("drops duplicates and never lets ';' split a value", () => {
    const lines = formatSafetyFactLines([
      { kind: "allergy", value: "fıstık; kivi" },
      { kind: "allergy", value: "Fıstık, kivi" },
    ]);
    expect(lines).toEqual(['allergies (told in chat): "fıstık, kivi"']);
  });

  it("keeps onboarding health conditions as safety state (health_limitations)", () => {
    const state = "health_limitations: astım; experience_level: beginner; streak: 3";
    expect(splitSafetyAndGeneralState(state).safetyState).toBe("health_limitations: astım");
  });

  it("keeps every allergy when the onboarding note has ';' in it", () => {
    const state = buildStateSummary(null, "", { allergies: "fıstık; kabuklu deniz ürünü" });
    expect(splitSafetyAndGeneralState(state).safetyState).toBe(
      "allergies: fıstık, kabuklu deniz ürünü",
    );
  });

  it("does not cut a long onboarding health note at 120 characters", () => {
    const note = `${"a".repeat(300)} son kısım önemli`;
    expect(formatTrustedProfileContext({ healthConditions: note })).toContain("son kısım önemli");
  });

  it("never cuts safety lines when the user state is over budget", () => {
    const safety = `allergies: ${"x".repeat(2500)} END`;
    const state = `${safety}; experience_level: beginner; streak: ${"y".repeat(500)}`;
    const out = prioritizeTrustedUserState(state, 2000);
    expect(out).toContain("END");
  });

  it("adds chat safety facts to the coach state", () => {
    const state = buildStateSummary(null, "", {
      safetyFactLines: ['allergies (told in chat): "fıstığa alerjim var"'],
    });
    expect(splitSafetyAndGeneralState(state).safetyState).toContain("fıstığa alerjim var");
  });

  it("safetyValueForPrompt flattens newlines and semicolons", () => {
    expect(safetyValueForPrompt("a;\nb")).toBe("a, b");
  });
});

describe("backfill from keyed memory", () => {
  it("maps old keyed facts", () => {
    expect(safetyFactFromMemoryKey("allergy", "fistik")?.kind).toBe("allergy");
    expect(safetyFactFromMemoryKey("injury", "diz")?.kind).toBe("injury");
    expect(safetyFactFromMemoryKey("diet_preference", "vegan")?.kind).toBe("diet_restriction");
    expect(safetyFactFromMemoryKey("diet_preference", "keto")).toBeNull();
    expect(safetyFactFromMemoryKey("sleep", "6h")).toBeNull();
  });
});

describe("saveSafetyFacts", () => {
  function fakeAdmin() {
    const inserted: unknown[] = [];
    const admin = {
      from: () => ({
        insert: async (rows: unknown[]) => {
          inserted.push(...rows);
          return { error: null };
        },
      }),
    };
    return { admin: admin as never, inserted };
  }

  it("adds a second allergy next to the first instead of replacing it", async () => {
    const { admin, inserted } = fakeAdmin();
    const n = await saveSafetyFacts(admin, {
      userId: "u1",
      facts: [{ kind: "allergy", value: "süte alerjim var" }],
      existing: [{ kind: "allergy", value: "fıstığa alerjim var" }],
    });
    expect(n).toBe(1);
    expect(inserted).toHaveLength(1);
  });

  it("does not store the same fact twice", async () => {
    const { admin, inserted } = fakeAdmin();
    const n = await saveSafetyFacts(admin, {
      userId: "u1",
      facts: [{ kind: "allergy", value: "Fıstığa alerjim var!" }],
      existing: [{ kind: "allergy", value: "fıstığa alerjim var" }],
    });
    expect(n).toBe(0);
    expect(inserted).toHaveLength(0);
  });
});
