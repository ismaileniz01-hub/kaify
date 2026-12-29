"use client";

import { useEffect, useRef, useState } from "react";
import { Footprints, RefreshCw } from "lucide-react";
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
import { SettingsGroup, SettingsRow, SettingsSwitch } from "./SettingsKit";

type Notice = { variant: "error" | "success" | "info"; key: string } | null;

/** The button is released after this even if the native side never answers. */
const CONNECT_GUARD_MS = PERMISSION_SHEET_MS + 5_000;

export function HealthStepsSection({ index = 0 }: { index?: number }) {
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

  const button = connected ? null : status === "needs_install" ? (
    <>
      <button type="button" className="ink-button ink-button--primary" disabled={busy !== null} onClick={() => void openHealthConnectInstall()}>
        {t("health.steps.install")}
      </button>
      <button type="button" className="ink-button" disabled={busy !== null} onClick={() => void handleConnect()}>
        {t("health.steps.connect")}
      </button>
    </>
  ) : status === "denied" && isAndroid ? (
    <button type="button" className="ink-button" disabled={busy !== null} onClick={() => void openHealthSettings()}>
      {t("health.steps.openSettings")}
    </button>
  ) : null;

  return (
    <SettingsGroup title={t("health.steps.title")} index={index} tone="maya">
      <SettingsRow
        icon={Footprints}
        tone="maya"
        label={t("health.steps.title")}
        hint={connected ? t("health.steps.connected") : busy === "connect" ? t("health.steps.connecting") : t("health.steps.desc")}
        control={
          <SettingsSwitch
            label={t("health.steps.title")}
            checked={connected}
            disabled={busy !== null || status === "unavailable" || status === "needs_install"}
            onChange={(next) => {
              if (!next) {
                void handleDisconnect();
                return;
              }
              // Before any await, so iOS still shows the Health sheet.
              requestStepAccessNow();
              void handleConnect();
            }}
          />
        }
      />
      {connected ? (
        <SettingsRow
          icon={RefreshCw}
          tone="leo"
          label={t("settings.steps.refresh")}
          disabled={busy !== null}
          onClick={() => void handleSync()}
        />
      ) : null}
      {notice && !(connected && notice.key === "health.steps.connected") ? (
        <div className="st-inset">
          <InlineAlert variant={notice.variant} message={t(notice.key)} />
        </div>
      ) : null}
      {button ? <div className="st-inset flex flex-wrap gap-2">{button}</div> : null}
    </SettingsGroup>
  );
}
