import { beforeEach, describe, expect, it, vi } from "vitest";

const generateClaudeJson = vi.fn();
const generateGeminiJson = vi.fn();
const createChatCompletion = vi.fn();
let geminiConfigured = false;

vi.mock("@/lib/ai/gemini.client", () => ({
  generateGeminiJson: (...args: unknown[]) => generateGeminiJson(...args),
  generateGeminiText: vi.fn(),
  isGeminiConfigured: () => geminiConfigured,
}));

vi.mock("@/lib/ai/claude.client", async (original) => ({
  ...(await original<typeof import("@/lib/ai/claude.client")>()),
  generateClaudeJson: (...args: unknown[]) => generateClaudeJson(...args),
  createChatCompletion: (...args: unknown[]) => createChatCompletion(...args),
  streamChatCompletion: vi.fn(),
}));

import { ModelRouter, photoReaderFor } from "@/lib/ai/model-router";
import { AiError } from "@/lib/ai/errors";

const validEnvelope = {
  quality: { score: 8, issues: [], tips: [] },
  observations: {
    visible_muscles: ["chests"],
    scores: { chests: 72 },
    overall_score: 72,
    food_analysis: {
      calories: 500,
      protein: 40,
      carb: 30,
      fat: 20,
    },
    ambiguity: [],
  },
};

describe("photo pipeline provider calls", () => {
  beforeEach(() => {
    geminiConfigured = false;
    generateClaudeJson.mockReset();
    generateGeminiJson.mockReset();
    createChatCompletion.mockReset();
    createChatCompletion.mockResolvedValue({
      content: "Coach synthesis",
      usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
    });
  });

  it("Maya successful photo: 1 vision + 1 text call, no quality_gate", async () => {
    generateClaudeJson.mockResolvedValue(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      userId: "u1",
      persona: "maya",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(generateClaudeJson).toHaveBeenCalledTimes(1);
    expect(createChatCompletion).toHaveBeenCalledTimes(1);
    expect(result.visionCalls).toBe(1);
    expect(result.textCalls).toBe(1);
    const visionCtx = generateClaudeJson.mock.calls[0][0] as {
      usageContext: { operation: string };
    };
    expect(visionCtx.usageContext.operation).toBe("vision");
    const textCtx = createChatCompletion.mock.calls[0][1] as {
      usageContext: { operation: string };
    };
    expect(textCtx.usageContext.operation).toBe("synthesis");
  });

  it("Leo successful photo: 1 vision + 1 text call", async () => {
    generateClaudeJson.mockResolvedValue(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      userId: "u1",
      persona: "leo",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(generateClaudeJson).toHaveBeenCalledTimes(1);
    expect(createChatCompletion).toHaveBeenCalledTimes(1);
    expect(result.visionCalls).toBe(1);
    expect(result.textCalls).toBe(1);
  });

  it("Gemini reads meal and adult body photos when it has a key", async () => {
    geminiConfigured = true;
    generateGeminiJson.mockResolvedValue(validEnvelope);
    for (const persona of ["maya", "leo"] as const) {
      await ModelRouter.analyzeImagePipeline({
        persona,
        locale: "en",
        image: { base64: "abc", mimeType: "image/jpeg" },
      });
    }
    expect(generateGeminiJson).toHaveBeenCalledTimes(2);
    expect(generateClaudeJson).not.toHaveBeenCalled();
  });

  it("an under-18 meal photo also goes to Gemini", async () => {
    geminiConfigured = true;
    generateGeminiJson.mockResolvedValue(validEnvelope);
    await ModelRouter.analyzeImagePipeline({
      persona: "maya",
      locale: "en",
      under18: true,
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(generateGeminiJson).toHaveBeenCalledTimes(1);
    expect(generateClaudeJson).not.toHaveBeenCalled();
  });

  it("an under-18 body scan goes to Claude on its configured effort, never Gemini", async () => {
    geminiConfigured = true;
    generateClaudeJson
      .mockRejectedValueOnce(new AiError("AI_TIMEOUT", "Claude request timed out"))
      .mockResolvedValueOnce(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      persona: "leo",
      locale: "en",
      under18: true,
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(result.visionCalls).toBe(2);
    expect(generateGeminiJson).not.toHaveBeenCalled();
    const first = generateClaudeJson.mock.calls[0][0] as { effort?: string };
    expect(first.effort).toBeUndefined();
  });

  it("Gemini's second look stays on Gemini", async () => {
    geminiConfigured = true;
    generateGeminiJson
      .mockResolvedValueOnce({ quality: { score: 8 } })
      .mockResolvedValueOnce(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      persona: "maya",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(result.visionCalls).toBe(2);
    expect(generateClaudeJson).not.toHaveBeenCalled();
    const retry = generateGeminiJson.mock.calls[1][0] as { thinkingLevel?: string };
    expect(retry.thinkingLevel).toBe("MINIMAL");
  });

  it("picks the photo reader", () => {
    expect(photoReaderFor("food", false, true)).toBe("gemini");
    expect(photoReaderFor("food", true, true)).toBe("gemini");
    expect(photoReaderFor("body", false, true)).toBe("gemini");
    expect(photoReaderFor("body", true, true)).toBe("claude");
    expect(photoReaderFor("body", true, false)).toBe("claude");
    expect(photoReaderFor("food", false, false)).toBe("claude");
  });

  it("insufficient quality stops before the synthesis", async () => {
    generateClaudeJson.mockResolvedValue({
      quality: { score: 2, issues: ["dark"], tips: ["light"] },
      observations: validEnvelope.observations,
    });
    await expect(
      ModelRouter.analyzeImagePipeline({
        persona: "leo",
        locale: "en",
        image: { base64: "abc", mimeType: "image/jpeg" },
      }),
    ).rejects.toMatchObject({ code: "AI_LOW_QUALITY" } satisfies Partial<AiError>);
    expect(createChatCompletion).not.toHaveBeenCalled();
  });

  it("looks a second time when the first envelope is invalid", async () => {
    generateClaudeJson
      .mockResolvedValueOnce({ quality: { score: 8 } })
      .mockResolvedValueOnce(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      persona: "maya",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(generateClaudeJson).toHaveBeenCalledTimes(2);
    expect(result.visionCalls).toBe(2);
    expect(result.summary).toBe("Coach synthesis");
    const retryArgs = generateClaudeJson.mock.calls[1][0] as {
      effort?: string;
    };
    expect(retryArgs.effort).toBe("medium");
  });

  it("looks a second time after a vision timeout", async () => {
    generateClaudeJson
      .mockRejectedValueOnce(new AiError("AI_TIMEOUT", "Claude request timed out"))
      .mockResolvedValueOnce(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      persona: "maya",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(generateClaudeJson).toHaveBeenCalledTimes(2);
    expect(result.visionCalls).toBe(2);
    expect(result.summary).toBe("Coach synthesis");
  });

  it("keeps a usable Maya summary when language rewrite still mismatches", async () => {
    const turkish = [
      "Bu tabakta tavuk pilav yoğurt ve bol yeşil salata görünüyor.",
      "Kalori tahminim altı yüz elli, protein otuz beş gram civarında.",
      "Kaydetmemi ister misin acaba?",
    ].join(" ");
    createChatCompletion
      .mockResolvedValueOnce({
        content: turkish,
        usage: { prompt_tokens: 10, completion_tokens: 20, total_tokens: 30 },
      })
      .mockResolvedValueOnce({
        content: turkish,
        usage: { prompt_tokens: 8, completion_tokens: 12, total_tokens: 20 },
      });
    generateClaudeJson.mockResolvedValue(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline({
      persona: "maya",
      locale: "en",
      image: { base64: "abc", mimeType: "image/jpeg" },
    });
    expect(result.summary).toContain("tavuk pilav");
    expect(createChatCompletion).toHaveBeenCalledTimes(2);
  });

  const maya = {
    persona: "maya" as const,
    locale: "en",
    image: { base64: "abc", mimeType: "image/jpeg" as const },
  };

  it("with Gemini configured, a failed photo gets a second Gemini look, not Claude", async () => {
    geminiConfigured = true;
    generateGeminiJson
      .mockRejectedValueOnce(new AiError("AI_UPSTREAM", "503"))
      .mockResolvedValueOnce(validEnvelope);
    const result = await ModelRouter.analyzeImagePipeline(maya);
    expect(generateGeminiJson).toHaveBeenCalledTimes(2);
    expect(generateClaudeJson).not.toHaveBeenCalled();
    expect(result.visionCalls).toBe(2);
  });

  it("a declined under-18 body scan is not taken to another provider", async () => {
    geminiConfigured = true;
    generateClaudeJson.mockRejectedValueOnce(
      new AiError("AI_BAD_OUTPUT", "Claude declined the request", { refusal: true }),
    );
    await expect(
      ModelRouter.analyzeImagePipeline({ ...maya, persona: "leo", under18: true }),
    ).rejects.toMatchObject({ code: "AI_BAD_OUTPUT" });
    expect(generateClaudeJson).toHaveBeenCalledTimes(1);
    expect(generateGeminiJson).not.toHaveBeenCalled();
  });
});
