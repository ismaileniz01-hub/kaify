"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import type { Paddle } from "@paddle/paddle-js";
import {
  getPaddleClientToken,
  getPaddleEnvironment,
  isPaddleConfigured,
} from "@/lib/billing/paddle-config";

type PaddleContextValue = {
  paddle: Paddle | undefined;
  ready: boolean;
  configured: boolean;
  checkoutCompleted: boolean;
  /** Price ID of the last completed checkout (first line item). */
  completedPriceId: string | null;
  /**
   * K-067: loads Paddle.js on demand. Paddle.js (and the ProfitWell script it
   * injects) used to load as soon as /pricing opened, before any cookie
   * consent. Call this from the checkout click instead.
   */
  ensurePaddle: () => Promise<Paddle | undefined>;
};

const PaddleContext = createContext<PaddleContextValue>({
  paddle: undefined,
  ready: false,
  configured: false,
  checkoutCompleted: false,
  completedPriceId: null,
  ensurePaddle: async () => undefined,
});

/** A Paddle transaction in the URL means the user is resuming a checkout. */
export function hasPaddleResumeParam(search: string): boolean {
  const params = new URLSearchParams(search);
  return Boolean(
    params.get("_ptxn") ?? params.get("transaction_id") ?? params.get("transactionId"),
  );
}

export function usePaddle(): PaddleContextValue {
  return useContext(PaddleContext);
}

export function PaddleProvider({ children }: { children: ReactNode }) {
  const [paddle, setPaddle] = useState<Paddle | undefined>();
  const [ready, setReady] = useState(false);
  const [checkoutCompleted, setCheckoutCompleted] = useState(false);
  const [completedPriceId, setCompletedPriceId] = useState<string | null>(null);
  const configured = isPaddleConfigured();
  const pending = useRef<Promise<Paddle | undefined> | null>(null);
  const mounted = useRef(true);

  const ensurePaddle = useCallback((): Promise<Paddle | undefined> => {
    if (pending.current) return pending.current;
    const token = getPaddleClientToken();
    if (!token) return Promise.resolve(undefined);
    pending.current = import("@paddle/paddle-js").then(({ initializePaddle }) =>
      initializePaddle({
        token,
        environment: getPaddleEnvironment(),
        eventCallback: (event) => {
          if (event.name === "checkout.completed") {
            setCompletedPriceId(event.data?.items?.[0]?.price_id ?? null);
            setCheckoutCompleted(true);
          }
        },
        checkout: {
          settings: {
            displayMode: "overlay",
            theme: "dark",
            locale: "en",
            // Requires Paddle Dashboard → Checkout → Checkout settings
            // → "Display discount field on the checkout" enabled.
            showAddDiscounts: true,
          },
        },
      }).then((instance) => {
        if (mounted.current) {
          setPaddle(instance);
          setReady(Boolean(instance));
        }
        return instance;
      }),
    );
    return pending.current;
  }, []);

  useEffect(() => {
    mounted.current = true;
    // Only a returning checkout (Paddle transaction in the URL) loads it eagerly.
    if (hasPaddleResumeParam(window.location.search)) void ensurePaddle();
    return () => {
      mounted.current = false;
    };
  }, [ensurePaddle]);

  const value = useMemo(
    () => ({ paddle, ready, configured, checkoutCompleted, completedPriceId, ensurePaddle }),
    [checkoutCompleted, completedPriceId, configured, ensurePaddle, paddle, ready],
  );

  return (
    <PaddleContext.Provider value={value}>{children}</PaddleContext.Provider>
  );
}
