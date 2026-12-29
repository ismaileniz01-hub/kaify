"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { KVKK_PATH, PRIVACY_PATH } from "@/lib/legal/constants";
import { useLang } from "@/lib/lang-context";

const TURKISH_TIME_ZONES = ["Europe/Istanbul", "Asia/Istanbul", "Turkey"];

function deviceIsInTurkey(): boolean {
  try {
    return TURKISH_TIME_ZONES.includes(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return false;
  }
}

/** The Turkish data protection notice is only for people in Türkiye or reading Turkish. */
export function useShowsKvkkNotice(): boolean {
  const { lang } = useLang();
  const [inTurkey, setInTurkey] = useState(false);
  useEffect(() => setInTurkey(deviceIsInTurkey()), []);
  return lang === "tr" || inTurkey;
}

/**
 * Links to the privacy documents. They are read, never "accepted": a notice is
 * not a contract, so it must not share a sentence with the Terms.
 */
export function LegalNoticeLinks({ className, newTab }: { className?: string; newTab?: boolean }) {
  const { t } = useLang();
  const kvkk = useShowsKvkkNotice();
  const target = newTab ? "_blank" : undefined;
  return (
    <>
      <Link href={PRIVACY_PATH} prefetch={false} target={target} className={className}>
        {t("login.privacy_link")}
      </Link>
      {kvkk ? (
        <>
          {" · "}
          <Link href={KVKK_PATH} prefetch={false} target={target} className={className} lang="tr">
            KVKK Aydınlatma Metni
          </Link>
        </>
      ) : null}
    </>
  );
}
