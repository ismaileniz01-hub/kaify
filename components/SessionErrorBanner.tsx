"use client";

import { InlineAlert } from "@/components/InlineAlert";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";

/** A refresh failed behind a cached screen; without one, SessionGate takes over. */
export function SessionErrorBanner() {
  const { t } = useLang();
  const { sessionError, isAuthenticated, refreshSession, clearSessionError } = useSession();

  if (!sessionError || !isAuthenticated) return null;

  return (
    <div className="session-error-banner fixed left-0 right-0 top-0 z-[90] px-4 pt-3">
      <InlineAlert
        message={t("session.error")}
        onRetry={() => void refreshSession()}
        retryLabel={t("session.retry")}
        onDismiss={clearSessionError}
      />
    </div>
  );
}
