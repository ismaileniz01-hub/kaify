"use client";

import { useEffect } from "react";
import Link from "next/link";
import { STATUS_BUTTON_PRIMARY, STATUS_BUTTON_QUIET, StatusScreen } from "@/components/StatusScreen";
import { useLang } from "@/lib/lang-context";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const { t } = useLang();

  useEffect(() => {
    console.error("[app] unhandled error:", error);
  }, [error]);

  return (
    <StatusScreen title={t("error.boundary.title")} text={t("error.boundary.subtitle")}>
      <button type="button" onClick={() => reset()} className={STATUS_BUTTON_PRIMARY}>
        {t("error.boundary.retry")}
      </button>
      <Link href="/welcome" className={STATUS_BUTTON_QUIET}>
        {t("error.boundary.home")}
      </Link>
    </StatusScreen>
  );
}
