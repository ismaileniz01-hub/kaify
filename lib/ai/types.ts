/** Shared, transport-agnostic AI types. */

export type ChatRole = "system" | "user" | "assistant";

export type ChatTurn = {
  role: ChatRole;
  content: string;
};

/** Token usage of one call. `prompt_tokens` includes cached input. */
export type TokenUsage = {
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  prompt_cache_hit_tokens?: number;
  /** Input written to the cache: billed above fresh input. */
  prompt_cache_write_tokens?: number;
};

/** Events emitted by the streaming text generator. */
export type StreamEvent =
  | { type: "delta"; content: string }
  | {
      type: "done";
      usage: TokenUsage | null;
      finishReason?: string | null;
    };

/** Inline image payload handed to the vision model. */
export type ImageInput = {
  base64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
};
