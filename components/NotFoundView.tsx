"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { STATUS_BUTTON_PRIMARY, StatusScreen } from "@/components/StatusScreen";
import { hasBrowserAuthCookie } from "@/lib/auth/browser-auth-hint";
import { useLang } from "@/lib/lang-context";

export function NotFoundView() {
  const { t } = useLang();
  // Members go back to the app; visitors to the home page, not to a sign-in form.
  const [home, setHome] = useState("/");
  useEffect(() => {
    if (hasBrowserAuthCookie()) setHome("/welcome");
  }, []);

  return (
    <StatusScreen code="404" title={t("error.not_found.title")} text={t("error.not_found.subtitle")}>
      <Link href={home} className={STATUS_BUTTON_PRIMARY}>
        {t("error.not_found.home")}
      </Link>
    </StatusScreen>
  );
}
