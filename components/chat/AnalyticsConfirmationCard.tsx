"use client";

import { useCallback, useState } from "react";
import { apiPost, IDEMPOTENCY_HEADER } from "@/lib/api/client";
import { useLang } from "@/lib/lang-context";
import { formatNumber } from "@/lib/i18n/format";
import { notifyAnalyticsUpdated } from "@/lib/analytics-client-cache";
import {
  resolvedConfirmationStatus,
  type ChatConfirmationPayload,
  type ConfirmationEdit,
} from "@/lib/analytics/confirmation-payload";
import {
  confirmationErrorKey,
  confirmationIdempotencyKey,
  confirmationKind,
  confirmationSummaryLine,
  isFinalConfirmError,
  isRetryableConfirmError,
  type ConfirmAction,
} from "@/lib/analytics/confirmation-client";
import { AnalyticsEditSheet } from "@/components/chat/AnalyticsEditSheet";

/** The server waits on the save and cache refresh; 12s was too short. */
const CONFIRM_TIMEOUT_MS = 25_000;
const QUIET_RETRY_DELAY_MS = 1_500;

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => globalThis.setTimeout(resolve, ms));
}

export function AnalyticsConfirmationCard({
  payload,
  onResolved,
}: {
  payload: ChatConfirmationPayload;
  onResolved?: (status: "confirmed" | "rejected") => void;
}) {
  const { t, lang } = useLang();
  const fmt = useCallback(
    (value: number, digits = 0) =>
      formatNumber(value, lang, { maximumFractionDigits: digits }),
    [lang],
  );
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState<"confirmed" | "rejected" | null>(
    resolvedConfirmationStatus(payload),
  );
  // A typed "evet" / "hayır" in chat can answer this card from outside.
  const incomingStatus = resolvedConfirmationStatus(payload);
  const [seenStatus, setSeenStatus] = useState(incomingStatus);
  if (incomingStatus !== seenStatus) {
    setSeenStatus(incomingStatus);
    if (incomingStatus) setDone(incomingStatus);
  }
  const [errorKey, setErrorKey] = useState<string | null>(null);
  const [dead, setDead] = useState(false);
  const [editing, setEditing] = useState(false);
  const [card, setCard] = useState(payload);
  const [lastTry, setLastTry] = useState<{
    action: ConfirmAction;
    edit: ConfirmationEdit | null;
  } | null>(null);
  const kind = confirmationKind(card);

  const send = async (action: ConfirmAction, edit: ConfirmationEdit | null) => {
    const key = confirmationIdempotencyKey(card.pendingId, action, edit);
    const body = { pendingId: card.pendingId, action, ...(edit ?? {}) };
    const post = () =>
      apiPost("/api/analytics/confirm", body, { [IDEMPOTENCY_HEADER]: key }, {
        timeoutMs: CONFIRM_TIMEOUT_MS,
      });
    try {
      await post();
    } catch (error) {
      if (!isRetryableConfirmError(error)) throw error;
      // Same key: if the first try saved, the server answers with that result.
      await wait(QUIET_RETRY_DELAY_MS);
      await post();
    }
  };

  const act = async (action: ConfirmAction, edit: ConfirmationEdit | null = null) => {
    if (busy || done || dead) return;
    setBusy(true);
    setErrorKey(null);
    setLastTry({ action, edit });
    try {
      await send(action, edit);
      const status = action === "reject" ? "rejected" : "confirmed";
      setEditing(false);
      setDone(status);
      notifyAnalyticsUpdated();
      onResolved?.(status);
    } catch (error) {
      setErrorKey(confirmationErrorKey(error));
      if (isFinalConfirmError(error)) {
        setDead(true);
        setEditing(false);
      }
    } finally {
      setBusy(false);
    }
  };

  const saveEdit = (edit: ConfirmationEdit) => {
    if (edit.kind === "meal") {
      setCard((c) => ({
        ...c,
        calories: edit.calories,
        protein: edit.protein ?? c.protein,
        carbs: edit.carbs ?? c.carbs,
        fat: edit.fat ?? c.fat,
      }));
    } else if (edit.kind === "water") {
      setCard((c) => ({ ...c, waterLiters: edit.waterLiters }));
    } else {
      setCard((c) => ({
        ...c,
        workoutsCompleted: edit.workoutsCompleted ?? c.workoutsCompleted,
        caloriesBurned: edit.caloriesBurned ?? c.caloriesBurned,
      }));
    }
    void act("correct", edit);
  };

  if (done === "confirmed") {
    return (
      <p className="mt-2 text-xs text-emerald-300">{t("analytics.confirm.done")}</p>
    );
  }
  if (done === "rejected") {
    return <p className="mt-2 text-xs text-zinc-500">{t("analytics.confirm.skipped")}</p>;
  }

  const canEdit = kind === "meal" || kind === "water" || kind === "workout";
  const retrying = errorKey !== null && !dead && lastTry !== null;

  return (
    <div
      className="chat-confirm-settle mt-2 rounded-xl border border-white/10 bg-black/30 p-3"
      data-keyboard-scope
    >
      <p className="text-xs text-zinc-300">{confirmationSummaryLine(card, t, fmt)}</p>
      {typeof card.confidence === "number" && card.confidence < 0.7 ? (
        <p className="mt-1 text-[11px] text-amber-300">{t("analytics.confirm.low_confidence")}</p>
      ) : null}
      {errorKey ? (
        <p className="mt-2 text-xs text-red-300" role="alert">
          {t(errorKey)}
        </p>
      ) : null}
      {dead ? null : (
        <div className="mt-2 flex gap-2">
          <button
            type="button"
            data-keyboard-cta
            disabled={busy}
            onClick={() =>
              void (retrying && lastTry
                ? act(lastTry.action, lastTry.edit)
                : act("confirm"))
            }
            className="flex-1 rounded-lg bg-emerald-600/80 py-2 text-xs font-semibold text-white disabled:opacity-50"
          >
            {retrying ? t("common.retry") : t("analytics.confirm.yes")}
          </button>
          {canEdit ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(true)}
              className="rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-zinc-200 disabled:opacity-50"
            >
              {t("analytics.confirm.edit")}
            </button>
          ) : null}
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("reject")}
            className="flex-1 rounded-lg border border-white/15 py-2 text-xs font-medium text-zinc-300 disabled:opacity-50"
          >
            {t("analytics.confirm.no")}
          </button>
        </div>
      )}
      {editing && canEdit ? (
        <AnalyticsEditSheet
          card={card}
          busy={busy}
          errorKey={errorKey}
          onCancel={() => setEditing(false)}
          onSave={saveEdit}
        />
      ) : null}
    </div>
  );
}
