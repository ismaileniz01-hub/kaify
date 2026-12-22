"use client";

import { useEffect, useRef, useState } from "react";
import { Activity, CheckCircle2 } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import {
  connectHealthSteps,
  disconnectHealthSteps,
  getHealthStepsStatus,
  isHealthStepsConnected,
  openHealthConnectInstall,
  openHealthSettings,
  PERMISSION_SHEET_MS,
  preloadHealthPlugin,
  requestStepAccessNow,
  StepSyncError,
  syncNativeHealthSteps,
  type HealthStepsStatus,
} from "@/lib/native/health-steps";
import { InlineAlert } from "@/components/InlineAlert";

type Notice = { variant: "error" | "success" | "info"; key: string } | null;

/** The button is released after this even if the native side never answers. */
const CONNECT_GUARD_MS = PERMISSION_SHEET_MS + 5_000;

export function HealthStepsSection() {
  const { t } = useLang();
  const native = useNativeApp();
  const [status, setStatus] = useState<HealthStepsStatus>("disconnected");
  const [busy, setBusy] = useState<"connect" | "sync" | "disconnect" | null>(null);
  const [notice, setNotice] = useState<Notice>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (native !== true) return;
    preloadHealthPlugin();
    setStatus(isHealthStepsConnected() ? "connected" : "disconnected");
    void getHealthStepsStatus().then((next) => {
      if (mounted.current && next !== "web") setStatus(next);
    });
  }, [native]);

  if (native !== true) return null;

  const isAndroid = typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent);

  const syncNow = async (force: boolean) => {
    try {
      const result = await syncNativeHealthSteps({ force });
      if (!mounted.current) return;
      setNotice(
        result.days > 0
          ? { variant: "success", key: "health.steps.synced" }
          : { variant: "info", key: "health.steps.empty" },
      );
    } catch (error) {
      if (!mounted.current) return;
      setNotice({
        variant: "error",
        key:
          error instanceof StepSyncError && error.reason === "save_failed"
            ? "health.steps.saveFailed"
            : "health.steps.readFailed",
      });
    }
  };

  const handleConnect = async () => {
    setBusy("connect");
    setNotice(null);
    let settled = false;
    const guard = window.setTimeout(() => {
      if (settled || !mounted.current) return;
      setBusy(null);
      setNotice({ variant: "error", key: "health.steps.timeout" });
    }, CONNECT_GUARD_MS);
    try {
      const next = await connectHealthSteps();
      settled = true;
      if (!mounted.current) return;
      setStatus(next);
      if (next === "connected") {
        setNotice({ variant: "success", key: "health.steps.connected" });
        setBusy("sync");
        await syncNow(true);
      } else if (next === "denied") {
        setNotice({ variant: "error", key: "health.steps.denied" });
      } else if (next === "needs_install") {
        setNotice({ variant: "info", key: "health.steps.needsInstall" });
      } else if (next === "unavailable") {
        setNotice({ variant: "error", key: "health.steps.unavailable" });
      } else {
        setNotice({ variant: "error", key: "health.steps.timeout" });
      }
    } catch {
      settled = true;
      if (mounted.current) setNotice({ variant: "error", key: "health.steps.timeout" });
    } finally {
      window.clearTimeout(guard);
      if (mounted.current) setBusy(null);
    }
  };

  const handleDisconnect = async () => {
    setBusy("disconnect");
    setNotice(null);
    try {
      const next = await disconnectHealthSteps();
      if (!mounted.current) return;
      setStatus(next);
      setNotice(isAndroid ? null : { variant: "info", key: "health.steps.iosOff" });
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const handleSync = async () => {
    setBusy("sync");
    setNotice(null);
    try {
      await syncNow(true);
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const connected = status === "connected";

  return (
    <section className="st-section">
      <h2 className="ink-label st-group-title">{t("health.steps.title")}</h2>
      <div className="ink-panel st-card">
        <div className="flex items-start gap-3">
          <div className="st-icon">
            <Activity className="h-4 w-4" strokeWidth={1.75} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="st-label">{t("health.steps.title")}</p>
            <p className="ink-meta">{t("health.steps.desc")}</p>
            {connected ? (
              <p
                className="mt-2 inline-flex items-center gap-1.5 text-sm text-emerald-300"
                data-testid="health-steps-connected"
              >
                <CheckCircle2 className="h-4 w-4" strokeWidth={2} aria-hidden />
                {t("health.steps.connected")}
              </p>
            ) : null}
            {notice && !(connected && notice.key === "health.steps.connected") ? (
              <InlineAlert className="mt-2" variant={notice.variant} message={t(notice.key)} />
            ) : null}
            <div className="mt-3 flex flex-wrap gap-2">
              {connected ? (
                <>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleSync()}
                    className="ink-button ink-button--primary disabled:opacity-50"
                  >
                    {t("analytics.refresh")}
                  </button>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void handleDisconnect()}
                    className="ink-button"
                  >
                    {t("health.steps.disconnect")}
                  </button>
                </>
              ) : status === "unavailable" ? null : (
                <>
                  <button
                    type="button"
                    disabled={busy !== null}
                    aria-busy={busy === "connect"}
                    onClick={() => {
                      if (status === "needs_install") {
                        void openHealthConnectInstall();
                        return;
                      }
                      // Before any await, so iOS still shows the Health sheet.
                      requestStepAccessNow();
                      void handleConnect();
                    }}
                    className="ink-button ink-button--primary disabled:opacity-50"
                  >
                    {busy === "connect"
                      ? t("health.steps.connecting")
                      : status === "needs_install"
                        ? t("health.steps.install")
                        : t("health.steps.connect")}
                  </button>
                  {status === "needs_install" ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void handleConnect()}
                      className="ink-button"
                    >
                      {t("health.steps.connect")}
                    </button>
                  ) : null}
                  {status === "denied" && isAndroid ? (
                    <button
                      type="button"
                      disabled={busy !== null}
                      onClick={() => void openHealthSettings()}
                      className="ink-button"
                    >
                      {t("health.steps.openSettings")}
                    </button>
                  ) : null}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
