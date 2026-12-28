"use client";

import { useId } from "react";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { useLang } from "@/lib/lang-context";

/** One question, two buttons. */
export function ConfirmDialog({
  open,
  title,
  body,
  confirmLabel,
  busy = false,
  bad = false,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  title: string;
  body: string;
  confirmLabel: string;
  busy?: boolean;
  bad?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { t } = useLang();
  const titleId = useId();
  return (
    <MotionDialog
      open={open}
      onClose={onCancel}
      labelledBy={titleId}
      panelClassName="st-dialog w-full max-w-sm"
      footer={
        <div className="flex gap-2 px-5 pb-5">
          <button type="button" className="ink-button flex-1" onClick={onCancel}>
            {t("common.cancel")}
          </button>
          <button
            type="button"
            className={`ink-button flex-1 ${bad ? "st-button--bad" : "ink-button--primary"}`}
            disabled={busy}
            onClick={onConfirm}
          >
            {confirmLabel}
          </button>
        </div>
      }
    >
      <div className="px-5 pb-2 pt-5">
        <h2 id={titleId} className="ink-title st-dialog__title">
          {title}
        </h2>
        <p className="ink-label mt-2">{body}</p>
      </div>
    </MotionDialog>
  );
}
