import type { ChatTurn } from "@/lib/ai/types";
import type { CoachId, Intent } from "@/lib/kaios/routing/intent";
import type { TokenBreakdown } from "@/lib/kaios/telemetry/tokens";
import type { TurnClock } from "@/lib/kaios/compiler/turn-moment";

/** Context depth: 0 casual → 3 program/council. */
export type ContextTier = 0 | 1 | 2 | 3;

export type RuntimeContext = {
  coach: CoachId;
  intent: Intent;
  locale: string;
  tier: ContextTier;
  /** Cache-stable coach capsules (CORE/SAFETY/locale applied in the compiler). */
  capsules: string[];
  /** Intent/task steering for the volatile turn block — not part of the cache prefix. */
  activeTask: string;
  continuationHint?: string;
  userState?: string;
  /**
   * Long-term memory block for this user and coach (cards, due events,
   * weekly progress). Stable for hours; cached between the coach prefix and
   * the chat history. Sent at every tier.
   */
  memoryBlock?: string;
  memoryItems?: string[];
  /** Compact structured teammate facts — never full other-coach personalities. */
  teamFacts?: string[];
  knowledge?: string[];
  /** Their local time and the last message's time (per turn, never cached). */
  clock?: TurnClock;
  /** History even when this turn sends none (a bare hello), to avoid reused lines. */
  recentTurns?: ChatTurn[];
  conversationTurns?: ChatTurn[];
  userMessage: string;
  outputSchemaName?: string;
  maxTokens: number;
  /**
   * A bare greeting or thank-you: the reply runs at low reasoning effort.
   * Never set for structured output or when safety state is present.
   */
  lightTurn?: boolean;
  /**
   * Per-coach thinking depth for this reply (sent as a turn effort message,
   * so the prompt cache is untouched). Absent = the configured chat effort.
   */
  turnEffort?: "low" | "high";
  /** Section token estimates (chars/4). */
  breakdown: TokenBreakdown;
};

export type BuildRuntimeContextInput = {
  coach: CoachId;
  message: string;
  locale?: string;
  intent?: Intent;
  route?: string;
  hasImage?: boolean;
  workflow?: string;
  userState?: string;
  memoryBlock?: string;
  memoryItems?: string[];
  teamFacts?: string[];
  knowledge?: string[];
  /** Their local time and the last message's time (per turn, never cached). */
  clock?: TurnClock;
  conversationTurns?: ChatTurn[];
  outputSchemaName?: string;
};
