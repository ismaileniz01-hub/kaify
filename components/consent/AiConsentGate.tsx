"use client";

import Link from "next/link";
import { useEffect, useState, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { apiGet, apiPost } from "@/lib/api/client";
import {
  CONSENT_TYPES,
  MEDICAL_DISCLAIMER_PATH,
  PRIVACY_VERSION,
  TERMS_PATH,
  TERMS_VERSION,
} from "@/lib/legal/constants";
import {
  CONSENT_REQUIRED_EVENT,
  aiConsentPostponed,
  rememberAiConsentLater,
} from "@/lib/legal/consent-prompt";
import { useLang } from "@/lib/lang-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";
import { hasNativeHandoffClient } from "@/lib/native/native-entry-boot";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { LegalNoticeLinks } from "@/components/consent/LegalNoticeLinks";

/** Settings stay reachable: exporting data and deleting the account need no consent. */
const SKIP_PREFIXES = ["/login", "/signup", "/privacy", "/terms", "/cookies", "/kvkk", "/disclaimer", "/delete-account", "/settings", "/api/"];

type ConsentStatus = {
  termsPrivacy: boolean;
  aiHealth: boolean;
  photoAnalysis: boolean;
};

const LINK = "text-violet-300 underline";

function Box({
  checked,
  onChange,
  children,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}) {
  return (
    <label className="flex cursor-pointer gap-3 rounded-xl border border-white/10 bg-white/5 p-3">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-1"
      />
      <span className="text-sm text-zinc-300">{children}</span>
    </label>
  );
}

/**
 * Two separate questions, asked one after the other:
 * 1. Terms accepted + privacy notice read (current version). Needed to go on.
 * 2. Health data and AI consent. Free choice: "Not now" closes it and the rest
 *    of the app keeps working. The coaches ask again, because the server
 *    refuses AI requests without this consent.
 */
export function AiConsentGate() {
  const { t } = useLang();
  const pathname = usePathname();
  const [status, setStatus] = useState<ConsentStatus | null>(null);
  const [termsChecked, setTermsChecked] = useState(false);
  const [noticeChecked, setNoticeChecked] = useState(false);
  const [healthChecked, setHealthChecked] = useState(false);
  const [aiChecked, setAiChecked] = useState(false);
  const [postponed, setPostponed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const needsTerms = status !== null && !status.termsPrivacy;
  const needsAi = status !== null && !status.aiHealth;
  const open = needsTerms || (needsAi && !postponed);
  // Keeps the text of the question on screen while the dialog closes.
  const [askingTerms, setAskingTerms] = useState(false);
  if (open && askingTerms !== needsTerms) setAskingTerms(needsTerms);

  useEffect(() => {
    if (SKIP_PREFIXES.some((p) => pathname.startsWith(p))) {
      setStatus(null);
      return;
    }
    // The coaches cannot answer without the consent, so the chat asks again.
    setPostponed(!pathname.startsWith("/chat") && aiConsentPostponed());

    void (async () => {
      if (!hasNativeHandoffClient()) {
        const supabase = tryCreateBrowserSupabaseClient();
        if (!supabase) return;
        const { data: userData } = await supabase.auth.getUser();
        if (!userData.user) {
          setStatus(null);
          return;
        }
      }

      try {
        const next = await apiGet<ConsentStatus>("/api/consent");
        setStatus(next);
      } catch {
        setStatus(null);
      }
    })();
  }, [pathname]);

  useEffect(() => {
    const ask = (event: Event) => {
      const type = (event as CustomEvent<{ consentType?: string }>).detail?.consentType;
      const missingTerms = type === CONSENT_TYPES.TERMS_PRIVACY;
      if (!missingTerms && type !== CONSENT_TYPES.AI_HEALTH) return;
      setPostponed(false);
      setStatus((prev) => {
        const base = prev ?? { termsPrivacy: true, aiHealth: true, photoAnalysis: false };
        return missingTerms ? { ...base, termsPrivacy: false } : { ...base, aiHealth: false };
      });
    };
    window.addEventListener(CONSENT_REQUIRED_EVENT, ask);
    return () => window.removeEventListener(CONSENT_REQUIRED_EVENT, ask);
  }, []);

  const canSubmit = askingTerms ? termsChecked && noticeChecked : healthChecked && aiChecked;

  const submit = async () => {
    if (!canSubmit) return;
    setLoading(true);
    setError(null);
    try {
      if (askingTerms) {
        await apiPost("/api/consent", {
          consentType: CONSENT_TYPES.TERMS_PRIVACY,
          metadata: {
            termsVersion: TERMS_VERSION,
            privacyVersion: PRIVACY_VERSION,
            termsAccepted: true,
            privacyNoticeRead: true,
            source: "app_reconsent_gate",
          },
        });
        setStatus((prev) => (prev ? { ...prev, termsPrivacy: true } : prev));
      } else {
        await apiPost("/api/consent", {
          consentType: CONSENT_TYPES.AI_HEALTH,
          metadata: { healthData: true, aiProcessing: true },
        });
        setStatus((prev) => (prev ? { ...prev, aiHealth: true } : prev));
      }
    } catch {
      setError(t("consent.error"));
    } finally {
      setLoading(false);
    }
  };

  const later = () => {
    rememberAiConsentLater();
    setPostponed(true);
    setError(null);
  };

  return (
    <MotionDialog
      open={open}
      onClose={askingTerms ? undefined : later}
      labelledBy="ai-consent-title"
      variant="sheet"
      closeOnBackdrop={false}
      className="z-[120]"
      panelClassName="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-2xl border border-white/10 bg-zinc-900 p-6 shadow-2xl sm:rounded-2xl"
    >
      <div data-sheet-scroll>
        <h2 id="ai-consent-title" className="text-lg font-bold text-white">
          {askingTerms ? t("consent.terms.title") : t("consent.ai.title")}
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-zinc-400">
          {askingTerms ? t("consent.terms.desc") : t("consent.ai.desc")}
        </p>

        <div className="mt-4 flex flex-col gap-2">
          {askingTerms ? (
            <>
              <Box checked={termsChecked} onChange={setTermsChecked}>
                {t("checkout.terms_consent")}{" "}
                <Link href={TERMS_PATH} className={LINK}>
                  {t("login.terms_link")}
                </Link>
                {" · "}
                <Link href={MEDICAL_DISCLAIMER_PATH} className={LINK}>
                  {t("login.disclaimer_link")}
                </Link>
              </Box>
              <Box checked={noticeChecked} onChange={setNoticeChecked}>
                {t("consent.notice_read")} <LegalNoticeLinks className={LINK} />
              </Box>
            </>
          ) : (
            <>
              <Box checked={healthChecked} onChange={setHealthChecked}>
                {t("consent.ai.health")}
              </Box>
              <Box checked={aiChecked} onChange={setAiChecked}>
                {t("consent.ai.processing")}
              </Box>
            </>
          )}
        </div>

        {askingTerms ? null : (
          <p className="mt-3 text-xs text-zinc-500">
            {t("consent.ai.footer")} <LegalNoticeLinks className={LINK} />
          </p>
        )}

        {error && <p className="mt-2 text-sm text-red-400">{error}</p>}

        <button
          type="button"
          disabled={loading || !canSubmit}
          onClick={() => void submit()}
          className="mt-4 w-full rounded-xl bg-violet-600 py-3 text-sm font-semibold text-white disabled:opacity-50"
        >
          {loading
            ? t("common.loading")
            : askingTerms
              ? t("consent.terms.accept")
              : t("consent.ai.accept")}
        </button>
        {askingTerms ? null : (
          <button
            type="button"
            disabled={loading}
            onClick={later}
            className="mt-2 min-h-11 w-full rounded-xl border border-white/15 py-3 text-sm font-semibold text-zinc-200"
          >
            {t("consent.later")}
          </button>
        )}
      </div>
    </MotionDialog>
  );
}
