"use client";

import { useEffect, useState } from "react";
import { useLang } from "@/lib/lang-context";

type AuthLoadingFallbackProps = {
  destination: "login" | "signup";
};

const RECOVERY_MS = 8_000;

export function AuthLoadingFallback({
  destination,
}: AuthLoadingFallbackProps) {
  const { t } = useLang();
  const [timedOut, setTimedOut] = useState(false);
  const kind = destination === "login" ? "signin" : "signup";
  const href = `/${destination}`;

  useEffect(() => {
    const timer = window.setTimeout(() => setTimedOut(true), RECOVERY_MS);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      className="landing-site flex min-h-dvh items-center justify-center bg-[var(--ink-0,#07060b)] px-6 text-center"
      role="status"
      aria-live="polite"
    >
      <div className="flex max-w-sm flex-col items-center gap-4">
        {!timedOut && (
          <div
            className="h-9 w-9 animate-spin rounded-full border-2 border-white/15 border-t-[#a98bff]"
            aria-hidden
          />
        )}
        <p className="text-sm text-zinc-300 [text-wrap:balance]">
          {t(timedOut ? `auth.fallback.slow_${kind}` : `auth.fallback.loading_${kind}`)}
        </p>
        <p className="text-xs leading-5 text-zinc-500 [text-wrap:pretty]">
          {t(timedOut ? "auth.fallback.slow_hint" : "auth.fallback.wait_hint")}{" "}
          <a
            className="font-semibold text-[#a98bff] underline underline-offset-4"
            href={href}
          >
            {t("auth.fallback.reload")}
          </a>
        </p>
        <noscript>
          <p className="text-xs leading-5 text-zinc-400">
            {t("auth.fallback.no_js")}{" "}
            <a className="font-semibold text-[#a98bff] underline" href={href}>
              {t("auth.fallback.reload")}
            </a>
          </p>
        </noscript>
      </div>
    </div>
  );
}
