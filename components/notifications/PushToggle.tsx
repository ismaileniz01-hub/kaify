"use client";

import { useState } from "react";
import { BellRing, BellOff, Loader2 } from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";
import { usePushToggle } from "./use-push-toggle";

/**
 * In-panel banner to enable/disable phone push notifications. Hidden entirely on
 * unsupported browsers. Requires explicit push consent before subscribing.
 */
export function PushToggle() {
  const { t } = useLang();
  const native = useNativeApp();
  const { state, hasConsent, enable: turnOn, disable } = usePushToggle();
  const [consentChecked, setConsentChecked] = useState(false);

  if (state === "loading" || state === "unsupported") return null;

  const enable = async () => {
    if (consentChecked || hasConsent) await turnOn();
  };

  return (
    <div className="push-wrap">
      <div className="push-card" data-state={state}>
        <div className="push-card__icon" aria-hidden>
          {state === "on" ? (
            <BellRing className="h-4 w-4" strokeWidth={1.75} />
          ) : (
            <BellOff className="h-4 w-4" strokeWidth={1.75} />
          )}
        </div>

        <div className="min-w-0 flex-1">
          <p className="st-label">
            {state === "on"
              ? t("notif.push.enabled_title")
              : t("notif.push.enable_title")}
          </p>
          <p className="ink-meta mt-0.5">
            {state === "denied"
              ? t(native ? "notif.push.denied_native" : "notif.push.denied")
              : state === "on"
                ? t("notif.push.enabled_desc")
                : t(native ? "notif.push.enable_desc_native" : "notif.push.enable_desc")}
          </p>
          {state === "off" && !hasConsent && (
            <label className="mt-2 flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 rounded border-white/20"
              />
              <span className="ink-meta">
                {t("notif.push.consent_checkbox")}
              </span>
            </label>
          )}
        </div>

        {state !== "denied" && (
          <button
            type="button"
            onClick={() => (state === "on" ? void disable() : void enable())}
            disabled={state === "busy" || (state === "off" && !hasConsent && !consentChecked)}
            className={`ink-button shrink-0 px-3 text-xs disabled:opacity-60${state === "on" ? "" : " ink-button--primary"}`}
          >
            {state === "busy" && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {state === "on"
              ? t("notif.push.disable_button")
              : t("notif.push.enable_button")}
          </button>
        )}
      </div>
    </div>
  );
}
