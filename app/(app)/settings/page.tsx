"use client";

import Link from "next/link";
import {
  Bell,
  CreditCard,
  Globe,
  LayoutDashboard,
  LifeBuoy,
  LogOut,
  Ruler,
  Shield,
  User,
  Volume2,
} from "lucide-react";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { AccountHero } from "@/components/settings/AccountHero";
import { AppVersion } from "@/components/settings/AppVersion";
import { ConfirmDialog } from "@/components/settings/ConfirmDialog";
import { HealthStepsSection } from "@/components/settings/HealthStepsSection";
import { InviteCard } from "@/components/settings/InviteCard";
import { LanguageSheet } from "@/components/settings/LanguageSheet";
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
  SettingsSwitch,
} from "@/components/settings/SettingsKit";
import { useUserSettings } from "@/components/settings/use-user-settings";
import { MEMBERSHIP_PATH } from "@/lib/auth/post-auth-redirect";
import { useLang, LANG_OPTIONS, hasStoredLangPreference, type UnitSystem } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { nativeShellLoginUrl } from "@/lib/native/sign-out-native";
import { useSession } from "@/lib/session-context";

const UNITS: UnitSystem[] = ["metric", "imperial"];

export default function SettingsRoute() {
  const { lang, setLang, unit, setUnit, t } = useLang();
  const { isAuthenticated, isLoading, isAdmin, profile, signOut } = useSession();
  const { settings, save, saved, error, dismissError, retry } = useUserSettings();
  const [langOpen, setLangOpen] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const [logoutLoading, setLogoutLoading] = useState(false);

  useEffect(() => {
    if (hasStoredLangPreference() || !isAuthenticated || !profile?.locale) return;
    const base = profile.locale.split("-")[0].toLowerCase();
    const match = LANG_OPTIONS.find((o) => o.code === profile.locale || o.code === base);
    if (match) setLang(match.code);
  }, [isAuthenticated, profile?.locale, setLang]);

  const handleLogout = useCallback(async () => {
    if (logoutLoading) return;
    setLogoutLoading(true);
    try {
      await signOut();
      if (window.location.pathname.startsWith("/settings")) {
        window.location.replace(nativeShellLoginUrl());
      }
    } finally {
      setLogoutLoading(false);
    }
  }, [logoutLoading, signOut]);

  const chooseUnit = async (next: UnitSystem) => {
    if (next === unit) return;
    void hapticSelection();
    const before = unit;
    setUnit(next);
    if (isAuthenticated && !(await save("unit", { unitSystem: next }))) setUnit(before);
  };

  const soundsOn = settings ? settings.soundEffects || settings.chatSounds : true;
  const langLabel = LANG_OPTIONS.find((o) => o.code === lang)?.label ?? lang;

  return (
    <SettingsPage
      root
      title={t("settings.title")}
      backHref="/welcome"
      error={error}
      onDismissError={dismissError}
      onRetry={retry}
    >
      {isAuthenticated || isLoading ? <AccountHero /> : null}

      <SettingsGroup title={t("settings.account")} index={1}>
        <SettingsRow
          icon={User}
          tone="leo"
          label={t("settings.personal")}
          hint={t("settings.personal.hint")}
          href="/settings/profile"
        />
        <SettingsRow
          icon={Shield}
          tone="maya"
          label={t("settings.privacy_security")}
          hint={t("settings.privacy_security.hint")}
          href="/settings/security"
        />
        <SettingsRow
          icon={CreditCard}
          tone="gold"
          label={t("membership.title")}
          hint={t("settings.membership.hint")}
          href={MEMBERSHIP_PATH}
        />
      </SettingsGroup>

      <SettingsGroup title={t("settings.app")} index={2}>
        <SettingsRow
          icon={Bell}
          tone="ember"
          label={t("settings.notifications")}
          hint={t("settings.notifications.hint")}
          href="/settings/notifications"
        />
        <SettingsRow
          icon={Globe}
          tone="leo"
          label={t("settings.lang")}
          value={langLabel}
          onClick={() => setLangOpen(true)}
        />
        <SettingsRow
          icon={Ruler}
          tone="kai"
          label={t("settings.unit")}
          saved={saved === "unit"}
          control={
            <span
              className="ink-segmented st-segmented"
              role="group"
              aria-label={t("settings.unit")}
              style={{ "--count": UNITS.length, "--index": UNITS.indexOf(unit) } as CSSProperties}
            >
              <span className="ink-segmented__thumb" aria-hidden />
              {UNITS.map((option) => (
                <button
                  key={option}
                  type="button"
                  aria-pressed={unit === option}
                  aria-label={t(`settings.unit.${option}` as "settings.unit.metric")}
                  className="ink-segmented__option"
                  onClick={() => void chooseUnit(option)}
                >
                  {option === "metric" ? "kg · cm" : "lb · ft"}
                </button>
              ))}
            </span>
          }
        />
        {isAuthenticated ? (
          <SettingsRow
            icon={Volume2}
            tone="maya"
            label={t("settings.sounds")}
            hint={t("settings.sounds.hint")}
            saved={saved === "sounds"}
            control={
              <SettingsSwitch
                label={t("settings.sounds")}
                checked={soundsOn}
                disabled={!settings}
                onChange={(next) => void save("sounds", { soundEffects: next, chatSounds: next })}
              />
            }
          />
        ) : null}
      </SettingsGroup>

      {isAuthenticated ? <HealthStepsSection index={3} /> : null}

      {isAuthenticated ? <InviteCard index={4} /> : null}

      <SettingsGroup title={t("settings.support")} index={5}>
        <SettingsRow
          icon={LifeBuoy}
          tone="kai"
          label={t("settings.help")}
          hint={t("settings.help.hint")}
          href="/settings/contact"
        />
        {isAuthenticated && isAdmin ? (
          <SettingsRow
            icon={LayoutDashboard}
            tone="gold"
            label={t("settings.admin.hub")}
            hint={t("settings.admin.hub.hint")}
            href="/admin"
          />
        ) : null}
      </SettingsGroup>

      {isAuthenticated ? (
        <SettingsGroup index={6} tone="plain">
          <SettingsRow
            icon={LogOut}
            tone="plain"
            label={t("settings.logout")}
            onClick={() => setLogoutOpen(true)}
          />
        </SettingsGroup>
      ) : null}

      <footer className="st-footer">
        <nav aria-label={t("settings.legal_section")}>
          <Link href="/privacy">{t("settings.legal.privacy")}</Link>
          <Link href="/terms">{t("settings.legal.terms")}</Link>
          <Link href="/cookies">{t("settings.legal.cookies")}</Link>
        </nav>
        <AppVersion />
      </footer>

      <LanguageSheet open={langOpen} onClose={() => setLangOpen(false)} />

      <ConfirmDialog
        open={logoutOpen}
        title={t("settings.logout.confirm_title")}
        body={t("settings.logout.confirm_body")}
        confirmLabel={t("settings.logout")}
        busy={logoutLoading}
        onCancel={() => setLogoutOpen(false)}
        onConfirm={() => void handleLogout()}
      />
    </SettingsPage>
  );
}
