"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import { apiGet } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";

/** Loads one admin endpoint; an error keeps what was on screen and offers a retry. */
export function useAdminData<T>(path: string, fallbackError: string) {
  const { t } = useLang();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const latest = useRef(path);

  const load = useCallback(() => {
    latest.current = path;
    setLoading(true);
    void apiGet<T>(path)
      .then((next) => {
        // A slow answer to an older search must not replace the newer one.
        if (latest.current !== path) return;
        setData(next);
        setError(null);
      })
      .catch((err) => {
        if (latest.current === path) setError(errorToMessage(err, t) || t(fallbackError));
      })
      .finally(() => {
        if (latest.current === path) setLoading(false);
      });
  }, [path, fallbackError, t]);

  useOfflineRetry(load);
  useEffect(() => load(), [load]);

  return { data, setData, error, setError, loading, reload: load };
}
