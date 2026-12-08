"use client";

import { useCallback, useEffect, useState } from "react";

const HEARTS_KEY = "kaify-chat-hearts";
const HEARTS_LIMIT = 300;

/**
 * Double-tap hearts on coach messages. A small, private bit of play: kept on
 * this device only and never sent anywhere.
 */
export function useChatHearts(onHeart?: () => void) {
  const [hearts, setHearts] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    try {
      const raw = localStorage.getItem(HEARTS_KEY);
      if (raw) setHearts(new Set(JSON.parse(raw) as string[]));
    } catch {
      // Storage may be blocked; hearts simply start empty.
    }
  }, []);

  const toggleHeart = useCallback(
    (id: string) => {
      const next = new Set(hearts);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
        onHeart?.();
      }
      setHearts(next);
      try {
        localStorage.setItem(HEARTS_KEY, JSON.stringify([...next].slice(-HEARTS_LIMIT)));
      } catch {
        // Not saved; the heart still shows for this visit.
      }
    },
    [hearts, onHeart],
  );

  return { hearts, toggleHeart };
}
