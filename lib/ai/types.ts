/** Shared, transport-agnostic AI types. */

export type ChatRole = "system" | "user" | "assistant";

export type ChatTurn = {
  role: ChatRole;
  content: string;
  /** When a history message was sent (ISO). Never sent to the model. */
  at?: string;
  /**
   * Claude only: end a prompt-cache entry after this turn. Set on the last
   * history turn so the next request reads the whole conversation so far.
   */
  cacheBreakpoint?: boolean;
  /**
   * Claude only, on a system turn after the user's message: reasoning effort
   * for this reply. Leaves the cached prefix and history intact.
   */
  effort?: "low" | "medium" | "high";
};

/** Token usage of one call. `prompt_tokens` includes cached input. */
export type TokenUsage = {
  /** Who served the call: prices differ, and so does the chat allowance it uses. */
  provider?: "anthropic" | "gemini";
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
