"use client";

import Link from "next/link";
import { STATUS_BUTTON_PRIMARY, StatusScreen } from "@/components/StatusScreen";
import { useLang } from "@/lib/lang-context";

/** A chat or page inside the app that does not exist. */
export function NotFoundView() {
  const { t } = useLang();

  return (
    <StatusScreen title={t("error.not_found.title")} text={t("error.not_found.subtitle")}>
      <Link href="/welcome" className={STATUS_BUTTON_PRIMARY}>
        {t("error.not_found.home")}
      </Link>
    </StatusScreen>
  );
}
