import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api/errors";
import { isBodyTooLargeError, parseJsonWithLimit } from "@/lib/security/body-limit";

describe("parseJsonWithLimit / isBodyTooLargeError", () => {
  it("marks an oversized body as too large", async () => {
    const request = new Request("http://localhost/api/chat/team", {
      method: "POST",
      body: JSON.stringify({ message: "x".repeat(200) }),
    });
    const error = await parseJsonWithLimit(request, 64).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(isBodyTooLargeError(error)).toBe(true);
  });

  it("does not mark invalid JSON as too large", async () => {
    const request = new Request("http://localhost/api/chat/team", { method: "POST", body: "" });
    const error = await parseJsonWithLimit(request, 64).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(isBodyTooLargeError(error)).toBe(false);
  });
});
