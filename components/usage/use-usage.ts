"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet } from "@/lib/api/client";
import { useSession } from "@/lib/session-context";
import type { UsageStatusDTO } from "@/lib/types/domain.types";

const FRESH_MS = 30_000;
let cached: { userId: string; at: number; data: UsageStatusDTO } | null = null;

/** The member's allowances, shared by chat, settings and the membership page. */
export function useUsage() {
  const userId = useSession().profile?.id ?? null;
  const [state, setState] = useState<typeof cached>(cached);
  const [loading, setLoading] = useState(!cached);
  // Never another account's numbers after signing in as someone else.
  const usage = state && state.userId === userId ? state.data : null;

  const refresh = useCallback(async () => {
    if (!userId) return;
    try {
      const data = await apiGet<UsageStatusDTO>("/api/usage");
      cached = { userId, at: Date.now(), data };
      setState(cached);
    } catch {
      // Keep the last known numbers; the server enforces the limit anyway.
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    if (!userId) return;
    if (cached?.userId === userId && Date.now() - cached.at < FRESH_MS) {
      setState(cached);
      setLoading(false);
      return;
    }
    void refresh();
  }, [refresh, userId]);

  return { usage, loading, refresh };
}
