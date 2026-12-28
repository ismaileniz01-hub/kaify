"use client";

import Link from "next/link";
import {
  DELETE_ACCOUNT_PATH,
  PRIVACY_PATH,
  SUPPORT_EMAIL,
} from "@/lib/legal/constants";
import { useLang } from "@/lib/lang-context";

const SIGN_IN_HREF = `/login?mode=signin&next=/settings`;
const MAIL_HREF = `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent("Account deletion request")}`;

export function DeleteAccountRequestContent() {
  const { t } = useLang();

  return (
    <article className="lg-doc">
      <p className="lg-lead">{t("delete_account.intro")}</p>

      <section>
        <h2>{t("delete_account.how.title")}</h2>
        <ol>
          <li>{t("delete_account.how.app")}</li>
          <li>{t("delete_account.how.web")}</li>
          <li>
            {t("delete_account.how.email")}{" "}
            <a href={MAIL_HREF}>
              {SUPPORT_EMAIL}
            </a>
          </li>
        </ol>
      </section>

      <section>
        <h2>{t("delete_account.deleted.title")}</h2>
        <p>{t("delete_account.deleted.body")}</p>
      </section>

      <section>
        <h2>{t("delete_account.retained.title")}</h2>
        <p>{t("delete_account.retained.body")}</p>
      </section>

      <section>
        <h2>{t("delete_account.timeline.title")}</h2>
        <p>{t("delete_account.timeline.body")}</p>
      </section>

      <div className="lg-actions">
        <Link
          href={SIGN_IN_HREF}
          className="s-btn"
        >
          {t("delete_account.cta.signin")}
        </Link>
        <a
          href={MAIL_HREF}
          className="s-btn s-btn--quiet"
        >
          {t("delete_account.cta.email")}
        </a>
      </div>

      <p className="lg-date">
        {t("delete_account.privacy_lead")}{" "}
        <Link href={PRIVACY_PATH}>
          {t("legal.privacy_policy")}
        </Link>
        . {t("delete_account.url_hint", { path: DELETE_ACCOUNT_PATH })}
      </p>
    </article>
  );
}
