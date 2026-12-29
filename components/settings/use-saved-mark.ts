"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const SHOW_MS = 1800;

/** Which setting was saved last; clears itself so the tick fades away. */
export function useSavedMark() {
  const [saved, setSaved] = useState<string | null>(null);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current) window.clearTimeout(timer.current);
    },
    [],
  );

  const markSaved = useCallback((id: string) => {
    if (timer.current) window.clearTimeout(timer.current);
    setSaved(id);
    timer.current = window.setTimeout(() => setSaved(null), SHOW_MS);
  }, []);

  return { saved, markSaved };
}
