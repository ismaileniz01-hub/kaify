"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";
import { KAI_LEVEL_AVATARS } from "@/lib/kai-level";
import { useLang } from "@/lib/lang-context";
import { returnToNativeLoginShell } from "@/lib/native/sign-out-native";
import { publicAssetUrl } from "@/lib/public-asset-url";
import { useSession } from "@/lib/session-context";
import {
  loginPathFor,
  sessionGateView,
  SIGNED_OUT_FALLBACK_MS,
} from "@/lib/session/session-gate";

/**
 * Signed-in screens only ever show the member's own data. With no session the
 * person goes to sign-in; when the server cannot be reached they are told so
 * and can try again. Neither case may fall back to sample content.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const { t } = useLang();
  const { isLoading, isAuthenticated, sessionError, guestReason, refreshSession } = useSession();
  const [retrying, setRetrying] = useState(false);

  const view = sessionGateView({
    pathname,
    isLoading,
    isAuthenticated,
    sessionError,
    guestReason,
    retrying,
  });

  const retry = useCallback(async () => {
    setRetrying(true);
    try {
      await refreshSession();
    } finally {
      setRetrying(false);
    }
  }, [refreshSession]);

  // Back online: load by itself, also when a cached home is on screen.
  useEffect(() => {
    if (!sessionError) return;
    const onOnline = () => void retry();
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, [retry, sessionError]);

  useEffect(() => {
    if (view !== "leaving" || !guestReason) return;
    const timer = window.setTimeout(
      () => {
        void returnToNativeLoginShell().then((leftForShell) => {
          if (!leftForShell) router.replace(loginPathFor(pathname, guestReason));
        });
      },
      guestReason === "signed_out" ? SIGNED_OUT_FALLBACK_MS : 0,
    );
    return () => window.clearTimeout(timer);
  }, [guestReason, pathname, router, view]);

  if (view === "content") return children;

  if (view === "leaving") {
    return (
      <div className="app-ui">
        <main id="main-content" tabIndex={-1} className="phone-shell session-gate" aria-busy="true">
          <p className="sr-only">{t("common.loading")}</p>
        </main>
      </div>
    );
  }

  return (
    <div className="app-ui">
      <main id="main-content" tabIndex={-1} className="phone-shell session-gate">
        <Image
          src={publicAssetUrl(KAI_LEVEL_AVATARS[1])}
          alt=""
          width={112}
          height={112}
          className="session-gate__kai"
          priority
        />
        <h1 className="session-gate__title" role="alert">
          {t("session.error")}
        </h1>
        <button
          type="button"
          className="ink-button ink-button--primary touch-44"
          onClick={() => void retry()}
          disabled={retrying}
          aria-busy={retrying}
        >
          <RotateCw className={`h-4 w-4${retrying ? " animate-spin" : ""}`} aria-hidden />
          {t("session.retry")}
        </button>
      </main>
    </div>
  );
}
