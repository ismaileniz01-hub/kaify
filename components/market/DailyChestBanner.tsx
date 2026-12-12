"use client";

import { useCallback, useEffect, useState } from "react";
import { Gift, Timer } from "lucide-react";
import { KaiChestImage } from "./KaiChestImage";
import { InlineAlert } from "@/components/InlineAlert";
import { useLang } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { apiGet, apiPost, ApiClientError } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { hapticNotification } from "@/lib/native/haptics";
import type {
  DailyChestClaimDTO,
  DailyChestStatusDTO,
} from "@/lib/services/daily-chest.service";
import { DailyChestOpening } from "./DailyChestOpening";

type Props = {
  onClaimed?: (claim: DailyChestClaimDTO) => void;
};

function formatCountdown(iso: string): string {
  const diff = new Date(iso).getTime() - Date.now();
  if (diff <= 0) return "00:00:00";
  const h = Math.floor(diff / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

function nextUtcMidnightIso(): string {
  const d = new Date();
  d.setUTCHours(24, 0, 0, 0);
  return d.toISOString();
}

export function DailyChestBanner({ onClaimed }: Props) {
  const { t } = useLang();
  const { isAuthenticated, applyChestClaim } = useSession();
  const [status, setStatus] = useState<DailyChestStatusDTO | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [statusError, setStatusError] = useState(false);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [opening, setOpening] = useState(false);
  const [claimData, setClaimData] = useState<DailyChestClaimDTO | null>(null);
  const [claimLoading, setClaimLoading] = useState(false);
  const [countdown, setCountdown] = useState("");

  const loadStatus = useCallback(() => {
    if (!isAuthenticated) {
      setStatusLoading(false);
      setStatus(null);
      setStatusError(false);
      return;
    }
    setStatusLoading(true);
    setStatusError(false);
    setClaimError(null);
    apiGet<DailyChestStatusDTO>("/api/market/chest")
      .then((data) => {
        setStatus(data);
        setStatusError(false);
      })
      .catch(() => {
        setStatus(null);
        setStatusError(true);
      })
      .finally(() => setStatusLoading(false));
  }, [isAuthenticated]);

  useEffect(() => {
    loadStatus();
  }, [loadStatus]);

  useEffect(() => {
    if (!isAuthenticated) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") loadStatus();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [isAuthenticated, loadStatus]);

  useEffect(() => {
    if (!status?.nextClaimAt || status.canClaim) {
      setCountdown("");
      return;
    }
    const tick = () => setCountdown(formatCountdown(status.nextClaimAt!));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [status?.nextClaimAt, status?.canClaim]);

  const markClaimedToday = useCallback(() => {
    setStatus((prev) => ({
      canClaim: false,
      nextClaimAt: prev?.nextClaimAt ?? nextUtcMidnightIso(),
      utcDate: prev?.utcDate ?? new Date().toISOString().slice(0, 10),
    }));
  }, []);

  const canClaim = status?.canClaim ?? false;
  const showClaimed = !statusLoading && status !== null && !canClaim;

  const handleOpen = async () => {
    if (!isAuthenticated || claimLoading || statusLoading) return;
    if (status && !status.canClaim) return;

    setClaimLoading(true);
    setClaimError(null);
    setInfoMessage(null);
    try {
      const result = await apiPost<DailyChestClaimDTO>("/api/market/chest");
      applyChestClaim({
        gemBalance: result.gemBalance,
        freezieBalance: result.freezieBalance,
      });
      if (result.alreadyClaimed) {
        markClaimedToday();
        setInfoMessage(t("chest.already_claimed"));
        onClaimed?.(result);
        loadStatus();
        return;
      }
      setClaimData(result);
      setOpening(true);
      markClaimedToday();
      void hapticNotification("success");
    } catch (err) {
      if (err instanceof ApiClientError && err.code === "CONFLICT") {
        markClaimedToday();
        setInfoMessage(t("chest.already_claimed"));
        loadStatus();
        return;
      }
      void hapticNotification("error");
      setClaimError(errorToMessage(err, t) || t("chest.claim_failed"));
    } finally {
      setClaimLoading(false);
    }
  };

  const handleClose = () => {
    setOpening(false);
    const claimed = claimData;
    setClaimData(null);
    if (claimed) {
      onClaimed?.(claimed);
    }
    loadStatus();
  };

  const buttonLabel = (() => {
    if (!isAuthenticated) return t("chest.login_required");
    if (statusLoading || claimLoading) return t("chest.loading");
    if (statusError && !status) return t("chest.retry");
    if (showClaimed) return t("chest.claimed");
    return t("chest.claim");
  })();

  const buttonDisabled =
    !isAuthenticated ||
    statusLoading ||
    claimLoading ||
    (status !== null && !status.canClaim && !statusError);

  return (
    <>
      <div className="ink-panel w-full shrink-0 p-4">
        <p className="ink-label">
          {t("chest.daily_label")}
        </p>

        <div className="mt-3 flex items-center gap-3">
          <KaiChestImage size={72} pulse={canClaim && !statusLoading} />

          <div className="min-w-0 flex-1">
            <h3 className="ink-heading">
              {t("chest.daily_title")}
            </h3>
            <p className="mt-1 text-xs leading-snug text-[var(--fg-2)]">
              {t("chest.daily_desc")}
            </p>
            {showClaimed && countdown && (
              <p className="mt-1.5 flex items-center gap-1 text-[11px] text-[var(--fg-3)]">
                <Timer className="h-3 w-3 shrink-0" />
                {t("chest.next_in", { time: countdown })}
              </p>
            )}
          </div>
        </div>

        {statusError && !status && (
          <InlineAlert
            className="mt-3"
            message={t("chest.error")}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setStatusError(false)}
            onRetry={loadStatus}
            retryLabel={t("common.retry")}
          />
        )}
        {claimError && (
          <InlineAlert
            className="mt-3"
            message={claimError}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setClaimError(null)}
          />
        )}
        {infoMessage && (
          <InlineAlert
            variant="info"
            className="mt-3"
            message={infoMessage}
            dismissLabel={t("common.dismiss")}
            onDismiss={() => setInfoMessage(null)}
          />
        )}

        <button
          type="button"
          onClick={() => {
            if (statusError && !status) {
              loadStatus();
              return;
            }
            void handleOpen();
          }}
          disabled={buttonDisabled && !(statusError && !status)}
          className={`ink-button mt-4 w-full ${
            !buttonDisabled || (statusError && !status) ? "ink-button--primary" : "mk-disabled"
          }`}
        >
          <Gift className="h-4 w-4" />
          {buttonLabel}
        </button>
      </div>

      {opening && claimData && (
        <DailyChestOpening claim={claimData} onClose={handleClose} />
      )}
    </>
  );
}
