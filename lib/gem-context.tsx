"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { apiGet } from "./api/client";
import type { GemBalanceDTO } from "./services/gem-balance.service";
import { useSession } from "./session-context";

type GemContextValue = {
  /** The member's balance as the server last reported it. */
  gemState: GemBalanceDTO;
  refreshBalance: () => Promise<void>;
};

const NO_GEMS: GemBalanceDTO = { balance: 0, totalEarned: 0, totalSpent: 0 };

const GemContext = createContext<GemContextValue | null>(null);

export function GemProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, gemBalance } = useSession();
  const [gemState, setGemState] = useState<GemBalanceDTO>(NO_GEMS);

  useEffect(() => {
    setGemState(isAuthenticated ? gemBalance : NO_GEMS);
  }, [isAuthenticated, gemBalance]);

  const refreshBalance = useCallback(async () => {
    if (!isAuthenticated) return;
    setGemState(await apiGet<GemBalanceDTO>("/api/gems"));
  }, [isAuthenticated]);

  const value = useMemo<GemContextValue>(
    () => ({ gemState, refreshBalance }),
    [gemState, refreshBalance],
  );

  return <GemContext.Provider value={value}>{children}</GemContext.Provider>;
}

export function useGem(): GemContextValue {
  const ctx = useContext(GemContext);
  if (!ctx) {
    throw new Error("useGem must be used within a GemProvider");
  }
  return ctx;
}
