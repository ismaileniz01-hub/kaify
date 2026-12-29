"use client";

import { type ReactNode, useEffect, useRef, useState } from "react";
import { Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { apiPost, ApiClientError } from "@/lib/api/client";
import { errorToMessage } from "@/lib/i18n/api-error";
import { useLang } from "@/lib/lang-context";
import { InlineAlert } from "@/components/InlineAlert";

export function AdminHubGate({ children }: { children: ReactNode }) {
  const { t } = useLang();
  const [loading, setLoading] = useState(true);
  const [unlocked, setUnlocked] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needsMfa, setNeedsMfa] = useState(false);
  const [encryptionOff, setEncryptionOff] = useState(false);
  const lockGeneration = useRef(0);

  useEffect(() => {
    const generation = ++lockGeneration.current;
    void apiPost("/api/admin/hub/lock", {})
      .catch(() => undefined)
      .finally(() => {
        if (lockGeneration.current !== generation) return;
        setUnlocked(false);
        setLoading(false);
      });

    return () => {
      lockGeneration.current += 1;
      void apiPost("/api/admin/hub/lock", {}).catch(() => undefined);
    };
  }, []);

  const handleUnlock = async () => {
    if (!password.trim() || busy) return;
    setBusy(true);
    setError(null);
    setNeedsMfa(false);
    try {
      const result = await apiPost<{ unlocked: boolean; encryptionOff?: boolean }>("/api/admin/hub/verify", {
        password: password.trim(),
      });
      setEncryptionOff(Boolean(result.encryptionOff));
      setPassword("");
      setUnlocked(true);
    } catch (err) {
      const details = err instanceof ApiClientError ? (err.details as { reason?: string; missing?: string[] } | undefined) : undefined;
      if (details?.reason === "wrong_password") {
        setError(t("admin.gate.wrong_password"));
      } else if (details?.reason === "hub_not_configured") {
        setError(t("admin.gate.not_configured", { names: (details.missing ?? []).join(", ") }));
      } else if (details?.reason === "mfa_required") {
        setNeedsMfa(true);
        setError(t("admin.gate.mfa_required"));
      } else {
        setError(errorToMessage(err, t) || t("admin.gate.error"));
      }
    } finally {
      setBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="ad-gate">
        <Loader2 className="h-8 w-8 animate-spin" aria-hidden />
        <span className="sr-only" role="status">
          {t("common.loading")}
        </span>
      </div>
    );
  }

  if (!unlocked) {
    return (
      <main className="ad-gate">
        <form
          className="hb-card ad-gate__card"
          onSubmit={(event) => {
            event.preventDefault();
            void handleUnlock();
          }}
        >
          <span className="st-icon" data-tone="kai" aria-hidden>
            <Lock className="h-4 w-4" strokeWidth={1.9} />
          </span>
          <h1 className="ink-title">{t("admin.gate.title")}</h1>
          <p className="ink-label">{t("admin.gate.subtitle")}</p>
          <label htmlFor="hub-password" className="ink-meta">
            {t("admin.gate.password")}
          </label>
          <input
            id="hub-password"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="current-password"
            className="st-input st-input--field"
          />
          {error ? <InlineAlert variant="error" message={error} /> : null}
          {needsMfa ? (
            <Link href="/login/mfa?next=/admin" className="st-action">
              {t("admin.gate.mfa_link")}
            </Link>
          ) : null}
          <button type="submit" className="ink-button ink-button--primary" disabled={busy || !password.trim()}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
            {t("admin.gate.unlock")}
          </button>
          <Link href="/settings" className="st-action">
            {t("nav.back")}
          </Link>
        </form>
      </main>
    );
  }

  return (
    <>
      {encryptionOff ? <InlineAlert variant="error" message={t("admin.gate.encryption_off")} /> : null}
      {children}
    </>
  );
}
