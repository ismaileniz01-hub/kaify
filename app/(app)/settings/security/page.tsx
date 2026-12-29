"use client";

import { BellOff, Bot, Download, EyeOff, Mail, ShieldCheck, ShieldPlus } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { StepUpChallenge } from "@/components/auth/StepUpChallenge";
import { InlineAlert } from "@/components/InlineAlert";
import { usePushToggle } from "@/components/notifications/use-push-toggle";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { DeleteAccountSection } from "@/components/settings/DeleteAccountSection";
import { DevicesGroup } from "@/components/settings/DevicesGroup";
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
  SettingsSwitch,
} from "@/components/settings/SettingsKit";
import { TwoStepSheet } from "@/components/settings/TwoStepSheet";
import { useDataExport } from "@/components/settings/use-data-export";
import { useUserSettings } from "@/components/settings/use-user-settings";
import { apiDelete, apiGet } from "@/lib/api/client";
import { listVerifiedTotpFactors } from "@/lib/auth/mfa";
import { useLang } from "@/lib/lang-context";
import { CONSENT_TYPES } from "@/lib/legal/constants";
import { useSession } from "@/lib/session-context";
import { tryCreateBrowserSupabaseClient } from "@/lib/supabase/client";

type Asking = "ai" | "push" | null;

export default function SecuritySettingsPage() {
  const { t } = useLang();
  const { isAuthenticated } = useSession();
  const push = usePushToggle();
  const { settings, save, saved, markSaved, error, dismissError, retry } = useUserSettings();
  const { busy: exporting, exportData } = useDataExport();

  const [email, setEmail] = useState<string | null>(null);
  const [factorId, setFactorId] = useState<string | null>(null);
  const [twoStepOpen, setTwoStepOpen] = useState(false);
  const [aiConsent, setAiConsent] = useState(false);
  const [asking, setAsking] = useState<Asking>(null);
  const [needsStepUp, setNeedsStepUp] = useState(false);
  const [notice, setNotice] = useState<{ variant: "error" | "info"; text: string } | null>(null);

  const refreshAccount = useCallback(async () => {
    const supabase = tryCreateBrowserSupabaseClient();
    if (!supabase) return;
    const [factors, user] = await Promise.all([
      listVerifiedTotpFactors(supabase),
      supabase.auth.getUser(),
    ]);
    setFactorId(factors[0]?.id ?? null);
    setEmail(user.data.user?.email ?? null);
  }, []);

  useEffect(() => {
    if (!isAuthenticated) return;
    void refreshAccount().catch(() => undefined);
    void apiGet<{ aiHealth: boolean }>("/api/consent")
      .then((status) => setAiConsent(status.aiHealth))
      .catch(() => undefined);
  }, [isAuthenticated, refreshAccount]);

  const fail = (text: string) => setNotice({ variant: "error", text });

  const runExport = async () => {
    setNotice(null);
    const result = await exportData();
    if (result === "saved") markSaved("export");
    else if (result === "step_up") setNeedsStepUp(true);
    else if (result === "use_browser") setNotice({ variant: "info", text: t("settings.export.use_browser") });
    else if (result === "error") fail(t("settings.export.error"));
  };

  const withdraw = async (what: Exclude<Asking, null>) => {
    setAsking(null);
    setNotice(null);
    try {
      if (what === "ai") {
        await apiDelete("/api/consent", { consentType: CONSENT_TYPES.AI_HEALTH });
        setAiConsent(false);
      } else {
        await push.withdraw();
      }
      markSaved(what);
    } catch {
      fail(t("consent.revoke.error"));
    }
  };

  return (
    <SettingsPage
      title={t("settings.privacy_security")}
      error={error}
      onDismissError={dismissError}
      onRetry={retry}
    >
      {notice ? (
        <InlineAlert variant={notice.variant} message={notice.text} onDismiss={() => setNotice(null)} />
      ) : null}

      <SettingsGroup title={t("settings.signin")} index={0} note={t("settings.email.change")}>
        <SettingsRow
          icon={Mail}
          tone="leo"
          label={t("settings.email")}
          hint={<span className="st-break">{email ?? "—"}</span>}
        />
        <SettingsRow
          icon={factorId ? ShieldCheck : ShieldPlus}
          tone={factorId ? "maya" : "kai"}
          label={t("mfa.settings.short")}
          hint={factorId ? t("mfa.settings.enabled") : t("mfa.settings.hint")}
          value={factorId ? t("settings.state.on") : t("settings.state.off")}
          saved={saved === "mfa"}
          onClick={() => setTwoStepOpen(true)}
        />
      </SettingsGroup>

      <DevicesGroup index={1} onError={(text) => (text ? fail(text) : setNotice(null))} />

      <SettingsGroup title={t("settings.privacy")} index={2}>
        <SettingsRow
          icon={EyeOff}
          tone="kai"
          label={t("settings.leaderboard_opt_out")}
          hint={t("settings.leaderboard_opt_out.desc")}
          saved={saved === "leaderboard"}
          control={
            <SettingsSwitch
              label={t("settings.leaderboard_opt_out")}
              checked={settings?.leaderboardOptOut ?? false}
              disabled={!settings}
              onChange={(next) => void save("leaderboard", { leaderboardOptOut: next })}
            />
          }
        />
        {needsStepUp ? (
          <div className="st-inset">
            <StepUpChallenge
              onCancel={() => setNeedsStepUp(false)}
              onVerified={() => {
                setNeedsStepUp(false);
                void runExport();
              }}
            />
          </div>
        ) : (
          <SettingsRow
            icon={Download}
            tone="leo"
            label={t("settings.export.title")}
            hint={t("settings.export.hint")}
            saved={saved === "export"}
            disabled={exporting}
            onClick={() => void runExport()}
          />
        )}
      </SettingsGroup>

      <SettingsGroup title={t("settings.permissions")} index={3} note={t("settings.permissions.note")}>
        <SettingsRow
          icon={Bot}
          tone="gold"
          label={t("settings.permissions.ai")}
          hint={aiConsent ? t("settings.permissions.ai.on") : t("settings.permissions.ai.off")}
          saved={saved === "ai"}
          control={
            aiConsent ? (
              <button type="button" className="st-action st-action--bad" onClick={() => setAsking("ai")}>
                {t("settings.permissions.withdraw")}
              </button>
            ) : undefined
          }
        />
        <SettingsRow
          icon={BellOff}
          tone="ember"
          label={t("settings.permissions.push")}
          hint={push.hasConsent ? t("settings.permissions.push.on") : t("settings.permissions.push.off")}
          saved={saved === "push"}
          control={
            push.hasConsent ? (
              <button type="button" className="st-action st-action--bad" onClick={() => setAsking("push")}>
                {t("settings.permissions.withdraw")}
              </button>
            ) : undefined
          }
        />
      </SettingsGroup>

      {isAuthenticated ? (
        <SettingsGroup title={t("settings.delete.section")} index={4} danger>
          <DeleteAccountSection />
        </SettingsGroup>
      ) : null}

      <TwoStepSheet
        open={twoStepOpen}
        factorId={factorId}
        onClose={() => setTwoStepOpen(false)}
        onChanged={() => {
          markSaved("mfa");
          void refreshAccount().catch(() => undefined);
        }}
      />
      <ConfirmDialog
        open={asking !== null}
        bad
        title={t(asking === "push" ? "consent.revoke.push.title" : "consent.revoke.title")}
        body={t(asking === "push" ? "consent.revoke.push.desc" : "consent.revoke.desc")}
        confirmLabel={t("settings.permissions.withdraw")}
        onCancel={() => setAsking(null)}
        onConfirm={() => asking && void withdraw(asking)}
      />
    </SettingsPage>
  );
}
