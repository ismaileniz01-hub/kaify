import { describe, it, expect } from "vitest";
import {
  allowanceTokensForUsage,
  estimateCostMicroUsd,
  microToUsd,
  inputRatePer1M,
  outputRatePer1M,
} from "@/lib/ai/cost";

describe("ai/cost", () => {
  it("estimates Claude cost from token usage", () => {
    const result = estimateCostMicroUsd("anthropic", {
      prompt_tokens: 1_000_000,
      completion_tokens: 0,
      total_tokens: 1_000_000,
    });
    expect(result.usdMicro).toBe(Math.round(inputRatePer1M("anthropic") * 1_000_000));
    expect(microToUsd(result.usdMicro)).toBe(inputRatePer1M("anthropic"));
  });

  it("splits total-only usage heuristically", () => {
    const result = estimateCostMicroUsd("gemini", { total_tokens: 1000 });
    expect(result.totalTokens).toBe(1000);
    expect(result.promptTokens + result.completionTokens).toBe(1000);
  });

  it("defaults Gemini 3.5 Flash-Lite list rates when env unset", () => {
    const prevIn = process.env.AI_COST_GEMINI_INPUT_PER_1M;
    const prevOut = process.env.AI_COST_GEMINI_OUTPUT_PER_1M;
    delete process.env.AI_COST_GEMINI_INPUT_PER_1M;
    delete process.env.AI_COST_GEMINI_OUTPUT_PER_1M;
    try {
      expect(inputRatePer1M("gemini")).toBe(0.3);
      expect(outputRatePer1M("gemini")).toBe(2.5);
    } finally {
      if (prevIn === undefined) delete process.env.AI_COST_GEMINI_INPUT_PER_1M;
      else process.env.AI_COST_GEMINI_INPUT_PER_1M = prevIn;
      if (prevOut === undefined) delete process.env.AI_COST_GEMINI_OUTPUT_PER_1M;
      else process.env.AI_COST_GEMINI_OUTPUT_PER_1M = prevOut;
    }
  });

  it("prices cache reads at a tenth and cache writes at 125% of fresh input", () => {
    const { usdMicro } = estimateCostMicroUsd("anthropic", {
      prompt_tokens: 3_000_000,
      completion_tokens: 0,
      total_tokens: 3_000_000,
      prompt_cache_hit_tokens: 1_000_000,
      prompt_cache_write_tokens: 1_000_000,
    });
    // $0.10 fresh + $0.01 read + $0.125 written
    expect(usdMicro).toBe(235_000);
  });
});

describe("chat allowance", () => {
  it("1,000,000 allowance tokens are $0.70 of Claude spend, cache reads at their own price", () => {
    // 5,000 cached + 1,000 fresh input + 500 output at Haiku 5.5 list prices:
    // 0.05 + 0.1 + 0.25 thousandths of a dollar = 400 micro-dollars.
    const warm = { provider: "anthropic" as const, prompt_tokens: 6000, completion_tokens: 500, total_tokens: 6500, prompt_cache_hit_tokens: 5000 };
    expect(allowanceTokensForUsage(warm)).toBe(Math.ceil(400 / 0.7));
    // The same call with nothing cached uses about twice as much.
    const cold = { ...warm, prompt_cache_hit_tokens: 0 };
    expect(allowanceTokensForUsage(cold)).toBe(Math.ceil(850 / 0.7));
  });

  it("no usage uses nothing; a tiny call uses at least one token", () => {
    expect(allowanceTokensForUsage(null)).toBe(0);
    expect(allowanceTokensForUsage({ provider: "anthropic", prompt_tokens: 1, completion_tokens: 0, total_tokens: 1 })).toBe(1);
  });
});
