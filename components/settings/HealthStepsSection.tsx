"use client";

import { useEffect, useState } from "react";
import { Activity } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import {
  connectHealthSteps,
  disconnectHealthSteps,
  isHealthStepsConnected,
  preloadHealthPlugin,
  requestStepAccessNow,
  syncNativeHealthSteps,
  type HealthStepsStatus,
} from "@/lib/native/health-steps";
import { InlineAlert } from "@/components/InlineAlert";

export function HealthStepsSection() {
  const { t } = useLang();
  const native = useNativeApp();
  const [status, setStatus] = useState<HealthStepsStatus>("disconnected");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    if (native !== true) return;
    preloadHealthPlugin();
    setStatus(isHealthStepsConnected() ? "connected" : "disconnected");
  }, [native]);

  if (native !== true) return null;

  const handleConnect = async () => {
    setBusy(true);
    setMessage(null);
    const release = window.setTimeout(() => {
      setBusy(false);
      setStatus("disconnected");
      setMessage(t("health.steps.denied"));
    }, 16_000);
    try {
      const next = await connectHealthSteps();
      setStatus(next === "disconnected" ? "disconnected" : next);
      if (next === "connected") {
        setMessage(t("health.steps.synced"));
        void syncNativeHealthSteps()
          .then((count) => {
            setMessage(count > 0 ? t("health.steps.synced") : t("health.steps.empty"));
          })
          .catch(() => undefined);
      }
      if (next === "denied" || next === "disconnected") setMessage(t("health.steps.denied"));
      if (next === "unavailable") setMessage(t("health.steps.unavailable"));
    } catch {
      setStatus("denied");
      setMessage(t("health.steps.denied"));
    } finally {
      window.clearTimeout(release);
      setBusy(false);
    }
  };

  const handleDisconnect = () => {
    void revokeAndDisconnect();
  };

  const revokeAndDisconnect = async () => {
    setBusy(true);
    try {
      const next = await disconnectHealthSteps();
      setStatus(next);
    } finally {
      setBusy(false);
    }
  };

  const handleSync = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const count = await syncNativeHealthSteps();
      setMessage(count > 0 ? t("health.steps.synced") : t("health.steps.empty"));
    } catch {
      setMessage(t("health.steps.denied"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="st-section">
      <h2 className="ink-label st-group-title">
        {t("health.steps.title")}
      </h2>
      <div className="ink-panel st-card">
        <div className="flex items-start gap-3">
          <div className="st-icon">
            <Activity className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="st-label">{t("health.steps.title")}</p>
            <p className="ink-meta">{t("health.steps.desc")}</p>
            {message ? (
              <InlineAlert className="mt-2" message={message} />
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              {status === "connected" ? (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleSync()}
                    className="ink-button ink-button--primary disabled:opacity-50"
                  >
                    {t("analytics.refresh")}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleDisconnect}
                    className="ink-button"
                  >
                    {t("health.steps.disconnect")}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    requestStepAccessNow();
                    void handleConnect();
                  }}
                  className="ink-button ink-button--primary disabled:opacity-50"
                >
                  {t("health.steps.connect")}
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
