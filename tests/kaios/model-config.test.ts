import { describe, expect, it } from "vitest";
import {
  CLAUDE_DEFAULT_MODEL,
  GEMINI_DEFAULT_MODEL,
  GEMINI_DEFAULT_THINKING_LEVEL,
  gemini25ThinkingBudget,
  isAllowedClaudeModel,
  isAllowedGeminiModel,
  isGemini25FlashModel,
  isGemini3Model,
} from "@/lib/ai/models";
import { AiEnvError, getClaudeConfig, getGeminiConfig } from "@/lib/ai/env";
import { buildGeminiGenerationConfig } from "@/lib/ai/gemini.client";

describe("KAIOS model config contract", () => {
  it("defaults are the intended production IDs", () => {
    expect(CLAUDE_DEFAULT_MODEL).toBe("claude-haiku-5-5");
    expect(GEMINI_DEFAULT_MODEL).toBe("gemini-3.5-flash-lite");
    expect(GEMINI_DEFAULT_THINKING_LEVEL).toBe("LOW");
    expect(isAllowedClaudeModel(CLAUDE_DEFAULT_MODEL)).toBe(true);
    expect(isAllowedGeminiModel(GEMINI_DEFAULT_MODEL)).toBe(true);
    expect(isGemini25FlashModel("gemini-2.5-flash")).toBe(true);
    expect(isGemini3Model(GEMINI_DEFAULT_MODEL)).toBe(true);
  });

  it("keeps Gemini 2.5 Flash allowed as the rollback model", () => {
    expect(isAllowedGeminiModel("gemini-2.5-flash")).toBe(true);
  });

  it("3.5 Flash-Lite default vision config thinks LOW and omits temperature", () => {
    const config = buildGeminiGenerationConfig(GEMINI_DEFAULT_MODEL, { temperature: 0.2 });
    expect(config).toEqual({
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingLevel: "low" },
    });
  });

  it("rejects unknown / obsolete model IDs", () => {
    expect(isAllowedClaudeModel("gpt-4o")).toBe(false);
    expect(isAllowedClaudeModel("claude-haiku-4-5")).toBe(false);
    expect(isAllowedGeminiModel("gemini-pro-vision")).toBe(false);
    expect(isAllowedGeminiModel("gemini-1.5-flash")).toBe(false);
  });

  it("Gemini 2.5 Flash generation config uses thinkingBudget and temperature", () => {
    const config = buildGeminiGenerationConfig("gemini-2.5-flash", {
      temperature: 0.2,
      thinkingLevel: "MEDIUM",
    });
    expect(config).toEqual({
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
      temperature: 0.2,
      thinkingConfig: { thinkingBudget: gemini25ThinkingBudget("MEDIUM") },
    });
    expect(config).not.toHaveProperty("thinkingLevel");
  });

  it("2.5 Flash default thinking budget is off so vision JSON is not starved", () => {
    expect(gemini25ThinkingBudget("MEDIUM")).toBe(0);
    expect(gemini25ThinkingBudget("LOW")).toBe(0);
    const config = buildGeminiGenerationConfig("gemini-2.5-flash", {
      thinkingLevel: "LOW",
    });
    expect(config.thinkingConfig).toEqual({ thinkingBudget: 0 });
  });

  it("Gemini 3 generation config uses thinking medium and omits temperature", () => {
    const config = buildGeminiGenerationConfig("gemini-3.5-flash-lite", {
      temperature: 0.2,
      thinkingLevel: "MEDIUM",
    });
    expect(config).toEqual({
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
      thinkingConfig: { thinkingLevel: "medium" },
    });
    expect(config).not.toHaveProperty("temperature");
  });

  it("legacy Gemini 2 Flash-Lite generation config keeps temperature without thinking", () => {
    const config = buildGeminiGenerationConfig("gemini-2.5-flash-lite", {
      temperature: 0.2,
    });
    expect(config).toEqual({
      responseMimeType: "application/json",
      maxOutputTokens: 8192,
      temperature: 0.2,
    });
  });

  it("getClaudeConfig fails loud on an invalid CLAUDE_MODEL", () => {
    const prevKey = process.env.ANTHROPIC_API_KEY;
    const prevModel = process.env.CLAUDE_MODEL;
    process.env.ANTHROPIC_API_KEY = "sk-ant-valid-test-key-not-placeholder";
    process.env.CLAUDE_MODEL = "not-a-real-model";
    try {
      expect(() => getClaudeConfig()).toThrow(AiEnvError);
    } finally {
      if (prevKey === undefined) delete process.env.ANTHROPIC_API_KEY;
      else process.env.ANTHROPIC_API_KEY = prevKey;
      if (prevModel === undefined) delete process.env.CLAUDE_MODEL;
      else process.env.CLAUDE_MODEL = prevModel;
    }
  });

  it("getGeminiConfig fails loud on an invalid GEMINI_MODEL", () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_API_KEY = "AIza-valid-test-key-not-placeholder";
    process.env.GEMINI_MODEL = "gemini-pro-vision";
    try {
      expect(() => getGeminiConfig()).toThrow(AiEnvError);
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = prevModel;
    }
  });

  it("getGeminiConfig reads a shut-down GEMINI_MODEL as the default model", () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevModel = process.env.GEMINI_MODEL;
    process.env.GEMINI_API_KEY = "AIza-valid-test-key-not-placeholder";
    try {
      for (const retired of ["gemini-2.5-flash", "gemini-2.0-flash", " gemini-2.0-flash-lite "]) {
        process.env.GEMINI_MODEL = retired;
        expect(getGeminiConfig().model).toBe("gemini-3.5-flash-lite");
      }
      process.env.GEMINI_MODEL = "gemini-2.5-flash-lite";
      expect(getGeminiConfig().model).toBe("gemini-2.5-flash-lite");
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevModel === undefined) delete process.env.GEMINI_MODEL;
      else process.env.GEMINI_MODEL = prevModel;
    }
  });

  it("getGeminiConfig fails loud on an invalid GEMINI_THINKING_LEVEL", () => {
    const prevKey = process.env.GEMINI_API_KEY;
    const prevThink = process.env.GEMINI_THINKING_LEVEL;
    process.env.GEMINI_API_KEY = "AIza-valid-test-key-not-placeholder";
    process.env.GEMINI_THINKING_LEVEL = "turbo";
    try {
      expect(() => getGeminiConfig()).toThrow(AiEnvError);
    } finally {
      if (prevKey === undefined) delete process.env.GEMINI_API_KEY;
      else process.env.GEMINI_API_KEY = prevKey;
      if (prevThink === undefined) delete process.env.GEMINI_THINKING_LEVEL;
      else process.env.GEMINI_THINKING_LEVEL = prevThink;
    }
  });
});
