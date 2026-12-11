"use client";

import { useCallback, useEffect, useState } from "react";

const REACTIONS_KEY = "kaify-chat-reactions";
/** Hearts from before reactions; read once and carried over as ❤️. */
const HEARTS_KEY = "kaify-chat-hearts";
const LIMIT = 300;

export const REACTION_OPTIONS = ["❤️", "💪", "🔥", "👍", "😂"] as const;

/**
 * One reaction per coach message. A small, private bit of play: kept on this
 * device only and never sent anywhere. `lastReaction` lets the row play the
 * fly-up once for the reaction just picked.
 */
export function useChatReactions(onReact?: () => void) {
  const [reactions, setReactions] = useState<Map<string, string>>(() => new Map());
  const [lastReaction, setLastReaction] = useState<{ id: string; emoji: string; at: number } | null>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(REACTIONS_KEY);
      const next = new Map<string, string>(raw ? (JSON.parse(raw) as [string, string][]) : []);
      const hearts = localStorage.getItem(HEARTS_KEY);
      if (hearts) {
        for (const id of JSON.parse(hearts) as string[]) if (!next.has(id)) next.set(id, "❤️");
      }
      setReactions(next);
    } catch {
      // Storage may be blocked; reactions simply start empty.
    }
  }, []);

  const react = useCallback(
    (id: string, emoji: string) => {
      const next = new Map(reactions);
      if (next.get(id) === emoji) {
        next.delete(id);
        setLastReaction(null);
      } else {
        next.set(id, emoji);
        setLastReaction({ id, emoji, at: Date.now() });
        onReact?.();
      }
      setReactions(next);
      try {
        localStorage.setItem(REACTIONS_KEY, JSON.stringify([...next].slice(-LIMIT)));
        localStorage.removeItem(HEARTS_KEY);
      } catch {
        // Not saved; the reaction still shows for this visit.
      }
    },
    [reactions, onReact],
  );

  return { reactions, react, lastReaction };
}
