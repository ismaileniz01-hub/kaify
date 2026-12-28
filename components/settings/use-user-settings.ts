"use client";

import { useCallback, useEffect, useState } from "react";
import { apiGet, apiPatch } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { useOfflineRetry } from "@/hooks/useOfflineRetry";
import type { UserSettingsDTO } from "@/lib/services/settings.service";
import { useSavedMark } from "./use-saved-mark";

const SFX_KEY = "kaify-sfx-enabled";
const CHAT_SFX_KEY = "kaify-chat-sfx-enabled";

function storeSounds(settings: UserSettingsDTO): void {
  try {
    window.localStorage.setItem(SFX_KEY, String(settings.soundEffects));
    window.localStorage.setItem(CHAT_SFX_KEY, String(settings.chatSounds));
  } catch {
    // Private mode: the server copy still holds the choice.
  }
}

/**
 * The member's settings, shared by the settings screens. A change shows at
 * once, is saved, and goes back with an error line if the save fails.
 */
export function useUserSettings() {
  const { t, setUnit } = useLang();
  const { isAuthenticated } = useSession();
  const [settings, setSettings] = useState<UserSettingsDTO | null>(null);
  const [error, setError] = useState<{ text: string; load: boolean } | null>(null);
  const { saved, markSaved } = useSavedMark();

  const load = useCallback(() => {
    if (!isAuthenticated) return;
    apiGet<UserSettingsDTO>("/api/settings")
      .then((next) => {
        setSettings(next);
        storeSounds(next);
        setUnit(next.unitSystem);
        setError(null);
      })
      .catch(() => setError({ text: t("settings.load_error"), load: true }));
  }, [isAuthenticated, setUnit, t]);

  useEffect(load, [load]);
  useOfflineRetry(load);

  const save = useCallback(
    async (id: string, patch: Partial<UserSettingsDTO>): Promise<boolean> => {
      if (!settings) return false;
      const before = settings;
      const optimistic = { ...before, ...patch };
      setSettings(optimistic);
      storeSounds(optimistic);
      try {
        await apiPatch<UserSettingsDTO>("/api/settings", patch);
        setError(null);
        markSaved(id);
        return true;
      } catch {
        // Only the fields of this change go back: another switch may have been
        // tapped while this one was on its way.
        const undo = Object.fromEntries(
          Object.keys(patch).map((key) => [key, before[key as keyof UserSettingsDTO]]),
        );
        setSettings((now) => {
          const reverted = { ...(now ?? before), ...undo } as UserSettingsDTO;
          storeSounds(reverted);
          return reverted;
        });
        setError({ text: t("settings.save_error"), load: false });
        return false;
      }
    },
    [markSaved, settings, t],
  );

  return {
    settings,
    save,
    saved,
    markSaved,
    error: error?.text ?? null,
    dismissError: () => setError(null),
    retry: error?.load ? load : undefined,
  };
}
