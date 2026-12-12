"use client";

import Link from "next/link";
import {
  Fingerprint,
  Bell,
  Globe,
  LogOut,
  Search,
  Shield,
  LayoutDashboard,
  MessageCircle,
  CreditCard,
  User,
  Volume2,
  Check,
  Gift,
} from "lucide-react";
import { useState, useEffect, useMemo, useCallback, type CSSProperties } from "react";
import { InlineAlert } from "@/components/InlineAlert";
import { PushToggle } from "@/components/notifications/PushToggle";
import { useTheme } from "@/lib/theme-context";
import { hapticSelection } from "@/lib/native/haptics";
import { useLang, LANG_OPTIONS, hasStoredLangPreference } from "@/lib/lang-context";
import { useSession } from "@/lib/session-context";
import { apiGet, apiPatch } from "@/lib/api/client";
import { postClientProductEvent } from "@/lib/events/client-beacon";
import type { UserSettingsDTO } from "@/lib/services/settings.service";
import { UsageQuotaSection } from "@/components/settings/UsageQuotaSection";
import { HealthStepsSection } from "@/components/settings/HealthStepsSection";
import { NotificationScheduleSection } from "@/components/settings/NotificationScheduleSection";
import { AppHeader } from "@/components/navigation/AppHeader";
import { useScrollFocusedInputIntoView } from "@/hooks/useScrollFocusedInputIntoView";
import { useAndroidBackClose } from "@/hooks/useAndroidBackClose";
import { DeleteAccountSection } from "@/components/settings/DeleteAccountSection";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { StepUpChallenge } from "@/components/auth/StepUpChallenge";
import { useBillingPortal } from "@/components/billing/useBillingPortal";
import { useNativeApp } from "@/lib/native/platform";
import { nativeShellLoginUrl } from "@/lib/native/sign-out-native";

type SettingItem = {
  icon: typeof Bell;
  label: string;
  description: string;
  type: "toggle" | "select" | "link" | "info";
  value?: string;
  options?: string[];
  href?: string;
};

const SETTINGS_GROUPS: { title: string; items: SettingItem[] }[] = [
  {
    title: "settings.profile",
    items: [
      {
        icon: User,
        label: "settings.personal",
        description: "settings.personal.desc",
        type: "link",
        value: "settings.personal.action",
        href: "/welcome?profile=1",
      },
    ],
  },
  {
    title: "settings.legal_section",
    items: [
      {
        icon: Shield,
        label: "settings.legal.privacy",
        description: "settings.legal.privacy.desc",
        type: "link",
        value: "settings.legal.open",
        href: "/privacy",
      },
      {
        icon: Shield,
        label: "settings.legal.terms",
        description: "settings.legal.terms.desc",
        type: "link",
        value: "settings.legal.open",
        href: "/terms",
      },
      {
        icon: Shield,
        label: "settings.legal.cookies",
        description: "settings.legal.cookies.desc",
        type: "link",
        value: "settings.legal.open",
        href: "/cookies",
      },
    ],
  },
  {
    title: "settings.notifications",
    items: [
      { icon: Bell, label: "settings.workout", description: "settings.workout.desc", type: "toggle" },
      { icon: Bell, label: "settings.water", description: "settings.water.desc", type: "toggle" },
      { icon: Bell, label: "settings.notify_weekly", description: "settings.notify_weekly.desc", type: "toggle" },
      { icon: Bell, label: "settings.notify_praise", description: "settings.notify_praise.desc", type: "toggle" },
    ],
  },
  {
    title: "settings.language",
    items: [
      { icon: Globe, label: "settings.lang", description: "settings.lang.desc", type: "select", value: "Türkçe" },
      {
        icon: Globe,
        label: "settings.unit",
        description: "settings.unit.desc",
        type: "select",
        value: "settings.unit.metric",
        options: ["settings.unit.metric", "settings.unit.imperial"],
      },
    ],
  },
  {
    title: "settings.sound",
    items: [
      { icon: Volume2, label: "settings.sfx", description: "settings.sfx.desc", type: "toggle" },
      { icon: Volume2, label: "settings.chat.sfx", description: "settings.chat.sfx.desc", type: "toggle" },
    ],
  },
  {
    title: "settings.account",
    items: [
      {
        icon: CreditCard,
        label: "settings.billing",
        description: "settings.billing.desc",
        type: "link",
        value: "settings.billing.action",
      },
      {
        icon: MessageCircle,
        label: "settings.contact",
        description: "settings.contact.desc",
        type: "link",
        value: "settings.contact.action",
        href: "/settings/contact",
      },
      {
        icon: LogOut,
        label: "settings.logout",
        description: "settings.logout.desc",
        type: "link",
        value: "settings.logout.action",
        href: "/login",
      },
    ],
  },
];

const ADMIN_SETTINGS_GROUP: { title: string; items: SettingItem[] } = {
  title: "settings.admin.section",
  items: [
    {
      icon: LayoutDashboard,
      label: "settings.admin.hub",
      description: "settings.admin.hub.desc",
      type: "link",
      value: "settings.admin.hub.action",
      href: "/admin",
    },
  ],
};

const SFX_KEY = "kaify-sfx-enabled";
const CHAT_SFX_KEY = "kaify-chat-sfx-enabled";

function loadBoolean(key: string, fallback: boolean): boolean {
  if (typeof window === "undefined") return fallback;
  const val = localStorage.getItem(key);
  if (val === null) return fallback;
  return val === "true";
}

function saveBoolean(key: string, value: boolean) {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, value ? "true" : "false");
}

async function copyTextToClipboard(value: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const el = document.createElement("textarea");
      el.value = value;
      el.setAttribute("readonly", "");
      el.style.position = "fixed";
      el.style.left = "-9999px";
      document.body.appendChild(el);
      el.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(el);
      return ok;
    } catch {
      return false;
    }
  }
}

export default function SettingsPage() {
  const { theme, toggleTheme } = useTheme();
  const { lang, setLang, unit, setUnit, t } = useLang();
  useScrollFocusedInputIntoView();
  const { referralCode: sessionReferralCode, isAuthenticated, profile, isAdmin, signOut } =
    useSession();

  const [referralCode, setReferralCode] = useState("");
  const [referralCopied, setReferralCopied] = useState(false);
  const [userIdCopied, setUserIdCopied] = useState(false);
  const [langPickerOpen, setLangPickerOpen] = useState(false);
  const [langSearch, setLangSearch] = useState("");
  useAndroidBackClose(langPickerOpen, () => {
    setLangPickerOpen(false);
    setLangSearch("");
  });
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [logoutLoading, setLogoutLoading] = useState(false);
  const [logoutOpen, setLogoutOpen] = useState(false);
  const {
    openPortal,
    portalLoading,
    needsStepUp: needsBillingStepUp,
    setNeedsStepUp: setNeedsBillingStepUp,
    portalError,
  } = useBillingPortal();
  const native = useNativeApp();
  const [toggles, setToggles] = useState<Record<string, boolean>>({
    "settings.workout": true,
    "settings.water": false,
    "settings.notify_weekly": true,
    "settings.notify_praise": true,
    "settings.dark_mode": theme === "dark",
    "settings.sfx": loadBoolean(SFX_KEY, true),
    "settings.chat.sfx": loadBoolean(CHAT_SFX_KEY, true),
    "settings.leaderboard_opt_out": false,
    "settings.marketing_emails": true,
  });

  const persistSettings = useCallback(
    async (patch: Partial<UserSettingsDTO>) => {
      if (!isAuthenticated) return;
      try {
        await apiPatch<UserSettingsDTO>("/api/settings", patch);
        setSaveError(null);
      } catch {
        setSaveError(t("settings.save_error"));
      }
    },
    [isAuthenticated, t],
  );

  useEffect(() => {
    if (isAuthenticated && sessionReferralCode) {
      setReferralCode(sessionReferralCode);
      return;
    }
    if (!isAuthenticated) {
      import("@/lib/referral").then((m) => setReferralCode(m.getReferralCode()));
    }
  }, [isAuthenticated, sessionReferralCode]);

  const reloadSettings = useCallback(() => {
    if (!isAuthenticated) {
      setSettingsLoaded(true);
      return;
    }
    setLoadError(null);
    setSettingsLoaded(false);
    apiGet<UserSettingsDTO>("/api/settings")
      .then((s) => {
        setToggles((prev) => ({
          ...prev,
          "settings.workout": s.workoutReminders,
          "settings.water": s.waterReminder,
          "settings.notify_weekly": s.notifyWeekly,
          "settings.notify_praise": s.notifyPraise,
          "settings.sfx": s.soundEffects,
          "settings.chat.sfx": s.chatSounds,
          "settings.leaderboard_opt_out": s.leaderboardOptOut,
          "settings.marketing_emails": s.marketingEmails,
        }));
        saveBoolean(SFX_KEY, s.soundEffects);
        saveBoolean(CHAT_SFX_KEY, s.chatSounds);
        setUnit(s.unitSystem);
        setLoadError(null);
      })
      .catch(() => setLoadError(t("settings.load_error")))
      .finally(() => setSettingsLoaded(true));
  }, [isAuthenticated, setUnit, t]);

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

  useEffect(() => {
    reloadSettings();
  }, [reloadSettings]);

  useEffect(() => {
    if (hasStoredLangPreference()) return;
    if (isAuthenticated && profile?.locale) {
      const base = profile.locale.split("-")[0].toLowerCase();
      const match = LANG_OPTIONS.find((o) => o.code === base || o.code === profile.locale);
      if (match) setLang(match.code);
    }
  }, [isAuthenticated, profile?.locale, setLang]);

  const handleCopyReferral = async () => {
    if (!referralCode || referralCode === "......") return;
    const ok = await copyTextToClipboard(referralCode);
    if (ok) {
      setReferralCopied(true);
      setTimeout(() => setReferralCopied(false), 2000);
    }
  };

  const handleCopyUserId = async () => {
    if (!profile?.id) return;
    const ok = await copyTextToClipboard(profile.id);
    if (ok) {
      setUserIdCopied(true);
      setTimeout(() => setUserIdCopied(false), 2000);
    }
  };

  const handleShareReferral = async () => {
    if (!referralCode || referralCode === "......") return;
    const text = t("settings.referral.share_text", { code: referralCode });
    try {
      if (navigator.share) {
        await navigator.share({ title: t("settings.referral.share_title"), text });
        postClientProductEvent({
          name: "referral.shared",
          properties: { channel: "os" },
        });
        return;
      }
    } catch {
      // fall through to copy
    }
    const ok = await copyTextToClipboard(text);
    if (ok) {
      setReferralCopied(true);
      setTimeout(() => setReferralCopied(false), 2000);
      postClientProductEvent({
        name: "referral.shared",
        properties: { channel: "copy" },
      });
    }
  };

  const persistLocale = useCallback(
    async (code: string) => {
      if (!isAuthenticated) return;
      try {
        await apiPatch("/api/profile", { locale: code });
        setSaveError(null);
      } catch {
        setSaveError(t("settings.save_error"));
      }
    },
    [isAuthenticated, t],
  );

  const filteredLangs = useMemo(() => {
    if (!langSearch.trim()) return LANG_OPTIONS;
    const q = langSearch.toLowerCase();
    return LANG_OPTIONS.filter(
      (opt) => opt.label.toLowerCase().includes(q) || opt.code.toLowerCase().includes(q),
    );
  }, [langSearch]);

  useEffect(() => {
    setToggles((prev) => ({ ...prev, "settings.dark_mode": theme === "dark" }));
  }, [theme]);

  const toggleSwitch = async (label: string) => {
    void hapticSelection();
    if (label === "settings.dark_mode") {
      toggleTheme();
      return;
    }

    const prevVal = toggles[label];
    const newVal = !prevVal;
    setToggles((prev) => ({ ...prev, [label]: newVal }));

    if (label === "settings.sfx") saveBoolean(SFX_KEY, newVal);
    if (label === "settings.chat.sfx") saveBoolean(CHAT_SFX_KEY, newVal);

    if (!isAuthenticated) return;

    const patch: Partial<UserSettingsDTO> = {};
    if (label === "settings.workout") patch.workoutReminders = newVal;
    if (label === "settings.water") patch.waterReminder = newVal;
    if (label === "settings.notify_weekly") patch.notifyWeekly = newVal;
    if (label === "settings.notify_praise") patch.notifyPraise = newVal;
    if (label === "settings.sfx") patch.soundEffects = newVal;
    if (label === "settings.chat.sfx") patch.chatSounds = newVal;
    if (label === "settings.leaderboard_opt_out") patch.leaderboardOptOut = newVal;
    if (label === "settings.marketing_emails") patch.marketingEmails = newVal;

    if (Object.keys(patch).length === 0) return;

    try {
      await apiPatch<UserSettingsDTO>("/api/settings", patch);
      setSaveError(null);
    } catch {
      setToggles((prev) => ({ ...prev, [label]: prevVal }));
      if (label === "settings.sfx") saveBoolean(SFX_KEY, prevVal);
      if (label === "settings.chat.sfx") saveBoolean(CHAT_SFX_KEY, prevVal);
      setSaveError(t("settings.save_error"));
    }
  };

  const currentLangLabel = LANG_OPTIONS.find((o) => o.code === lang)?.label ?? lang;

  const settingsGroups = useMemo(() => {
    if (isAuthenticated && isAdmin) {
      return [ADMIN_SETTINGS_GROUP, ...SETTINGS_GROUPS];
    }
    return SETTINGS_GROUPS;
  }, [isAuthenticated, isAdmin]);

  return (
    <div className="phone-shell st-page relative flex flex-col">
      <AppHeader
        backHref="/welcome"
        backLabel={t("nav.back")}
        title={t("settings.title")}
      />

      <main className="st-board flex-1 overflow-y-auto">
        {loadError && (
          <InlineAlert
            className="mt-2"
            message={loadError}
            onDismiss={() => setLoadError(null)}
            onRetry={reloadSettings}
            retryLabel={t("common.retry")}
            dismissLabel={t("common.dismiss")}
          />
        )}
        {portalError && (
          <InlineAlert
            className="mt-2"
            variant="error"
            message={portalError}
            dismissLabel={t("common.dismiss")}
          />
        )}
        {needsBillingStepUp && (
          <div className="mt-3">
            <StepUpChallenge
              onCancel={() => setNeedsBillingStepUp(false)}
              onVerified={() => {
                setNeedsBillingStepUp(false);
                void openPortal();
              }}
            />
          </div>
        )}
        {saveError && (
          <InlineAlert
            className="mt-2"
            message={saveError}
            onDismiss={() => setSaveError(null)}
            dismissLabel={t("common.dismiss")}
          />
        )}

        {isAuthenticated && !settingsLoaded && (
          <div className="mt-4 space-y-2" aria-hidden>
            {[0, 1, 2].map((i) => (
              <div key={i} className="ink-skeleton h-14" />
            ))}
          </div>
        )}

        {isAuthenticated && <UsageQuotaSection />}
        {isAuthenticated && <HealthStepsSection />}
        {isAuthenticated && <NotificationScheduleSection />}

        {isAuthenticated && <PushToggle />}

        {(!isAuthenticated || settingsLoaded) &&
          settingsGroups.map((group, gi) => (
          <section
            key={group.title}
            className="st-section ink-enter"
            style={{ "--i": gi } as CSSProperties}
          >
            <h2 className="ink-label st-group-title">
              {t(group.title)}
            </h2>
            <div className="ink-panel st-group">
              {group.items.map((item, ii) => {
                if (item.label === "settings.billing" && native) {
                  return (
                    <div
                      key={item.label}
                      className="st-row st-row--top st-row--line"
                    >
                      <div className="st-icon">
                        <item.icon className="h-4 w-4" strokeWidth={1.75} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="st-label">{t(item.label)}</p>
                        <p className="ink-meta mt-0.5">
                          {t(item.description)}
                        </p>
                        <p className="ink-meta mt-1.5">
                          {t("myaccount.billing_on_website")}
                        </p>
                      </div>
                    </div>
                  );
                }
                const navigableHref =
                  item.type === "link" &&
                  item.href &&
                  item.label !== "settings.logout" &&
                  item.label !== "settings.billing"
                    ? item.href
                    : null;
                const rowClass = `st-row ${
                  ii < group.items.length - 1 ||
                  (group.title === "settings.profile" && isAuthenticated && profile?.id)
                    ? "st-row--line"
                    : ""
                }`;
                const iconAndLabels = (
                  <>
                  <div className="st-icon">
                    <item.icon className="h-4 w-4" strokeWidth={1.75} />
                  </div>

                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="st-label">{t(item.label)}</span>
                    <span className="ink-meta">{t(item.description)}</span>
                  </div>
                  </>
                );
                if (navigableHref) {
                  return (
                    <Link
                      key={item.label}
                      href={navigableHref}
                      className={`${rowClass} st-row--link`}
                      onClick={() => {
                        void hapticSelection();
                      }}
                    >
                      {iconAndLabels}
                      <span className="st-action shrink-0">
                        {t(item.value || "")}
                      </span>
                    </Link>
                  );
                }
                return (
                <div
                  key={item.label}
                  className={rowClass}
                >
                  {iconAndLabels}

                  <div className="shrink-0">
                    {item.type === "toggle" && (
                      <button
                        type="button"
                        disabled={isAuthenticated && !settingsLoaded}
                        onClick={() => void toggleSwitch(item.label)}
                        className="flex min-h-11 min-w-11 items-center justify-end"
                        aria-pressed={toggles[item.label]}
                        aria-label={t(item.label)}
                      >
                        <span
                          className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors ${
                            toggles[item.label] ? "bg-[var(--accent)]" : "bg-[var(--ink-4)]"
                          } ${isAuthenticated && !settingsLoaded ? "opacity-50" : ""}`}
                          aria-hidden
                        >
                          <span
                            className={`block h-6 w-6 rounded-full bg-white shadow transition-transform ${
                              toggles[item.label]
                                ? "translate-x-5 rtl:-translate-x-5"
                                : "translate-x-0"
                            }`}
                          />
                        </span>
                      </button>
                    )}
                    {item.type === "select" && item.label === "settings.lang" && (
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => setLangPickerOpen(!langPickerOpen)}
                          aria-expanded={langPickerOpen}
                          aria-haspopup="listbox"
                          aria-label={t("settings.language")}
                          className="touch-44 st-select flex max-w-[9.5rem] items-center gap-2"
                        >
                          <span className="truncate">{currentLangLabel}</span>
                          <svg
                            className={`h-3.5 w-3.5 text-[var(--fg-3)] transition-transform ${langPickerOpen ? "rotate-180" : ""}`}
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                          </svg>
                        </button>

                        {langPickerOpen && (
                          <>
                            <div
                              data-app-overlay="open"
                              className="fixed inset-0 z-40"
                              onClick={() => {
                                setLangPickerOpen(false);
                                setLangSearch("");
                              }}
                            />
                            <div className="fixed start-1/2 top-1/2 z-50 max-h-[min(70dvh,36rem)] w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 animate-in st-picker overflow-hidden">
                              <div className="relative border-b border-[var(--ink-line)] px-3 py-2.5">
                                <Search className="absolute left-5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--fg-3)]" />
                                <input
                                  type="text"
                                  value={langSearch}
                                  onChange={(e) => setLangSearch(e.target.value)}
                                  placeholder={`${t("settings.lang")}...`}
                                  aria-label={t("settings.lang")}
                                  autoFocus
                                  className="st-input w-full py-1.5 pl-7 pr-2"
                                />
                              </div>
                              <div className="max-h-[min(60dvh,28rem)] overflow-y-auto overscroll-contain py-1">
                                {filteredLangs.length === 0 ? (
                                  <div className="ink-meta px-4 py-6 text-center">
                                    {t("settings.lang_not_found")}
                                  </div>
                                ) : (
                                  filteredLangs.map((opt) => {
                                    const isActive = lang === opt.code;
                                    return (
                                      <button
                                        key={opt.code}
                                        type="button"
                                        onClick={() => {
                                          setLang(opt.code);
                                          void persistLocale(opt.code);
                                          setLangPickerOpen(false);
                                          setLangSearch("");
                                        }}
                                        className={`flex w-full items-center gap-3 px-4 py-2.5 text-left text-xs transition ${
                                          isActive
                                            ? "bg-[var(--ink-3)] text-[var(--fg-1)]"
                                            : "text-[var(--fg-2)] hover:bg-[var(--ink-2)] hover:text-[var(--fg-1)]"
                                        }`}
                                      >
                                        <span className="flex-1 truncate">{opt.label}</span>
                                        {isActive && (
                                          <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent)]" strokeWidth={2.5} />
                                        )}
                                      </button>
                                    );
                                  })
                                )}
                              </div>
                            </div>
                          </>
                        )}
                      </div>
                    )}
                    {item.type === "select" && item.label === "settings.unit" && (
                      <select
                        aria-label={t("settings.unit")}
                        value={unit === "metric" ? "settings.unit.metric" : "settings.unit.imperial"}
                        onChange={(e) => {
                          const next = e.target.value === "settings.unit.metric" ? "metric" : "imperial";
                          setUnit(next);
                          if (isAuthenticated) {
                            void persistSettings({ unitSystem: next });
                          }
                        }}
                        className="st-select"
                      >
                        <option value="settings.unit.metric" className="bg-[var(--ink-2)]">
                          {t("settings.unit.metric")}
                        </option>
                        <option value="settings.unit.imperial" className="bg-[var(--ink-2)]">
                          {t("settings.unit.imperial")}
                        </option>
                      </select>
                    )}
                    {item.type === "link" &&
                      (item.label === "settings.logout" ? (
                        <button
                          type="button"
                          onClick={() => setLogoutOpen(true)}
                          disabled={logoutLoading}
                          className="st-action disabled:opacity-50"
                        >
                          {logoutLoading ? "…" : t(item.value || "")}
                        </button>
                      ) : item.label === "settings.billing" ? (
                        native ? null : (
                        <button
                          type="button"
                          onClick={() => void openPortal()}
                          disabled={portalLoading}
                          className="st-action disabled:opacity-50"
                        >
                          {portalLoading ? "…" : t(item.value || "")}
                        </button>
                        )
                      ) : item.href ? (
                        <Link
                          href={item.href}
                          className="st-action"
                        >
                          {t(item.value || "")}
                        </Link>
                      ) : (
                        <span className="st-action">{t(item.value || "")}</span>
                      ))}
                  </div>
                </div>
                );
              })}
              {group.title === "settings.profile" && isAuthenticated && profile?.id && (
                <div className="st-row">
                  <div className="st-icon">
                    <Fingerprint className="h-4 w-4" strokeWidth={1.75} />
                  </div>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="st-label">{t("settings.user_id")}</span>
                    <span className="st-mono truncate">{profile.id}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopyUserId()}
                    className="st-action shrink-0"
                  >
                    {userIdCopied ? t("settings.user_id.copied") : t("settings.user_id.copy")}
                  </button>
                </div>
              )}
            </div>
          </section>
        ))}

        <section className="st-section ink-enter">
          <h2 className="ink-label st-group-title">
            {t("settings.delete.section")}
          </h2>
          <div className="ink-panel st-danger">
            {isAuthenticated && <DeleteAccountSection />}
          </div>
        </section>

        <section className="st-section ink-enter">
          <div className="ink-panel st-group">
            <div className="st-row st-row--top">
              <div className="st-icon">
                <Gift className="h-4 w-4" strokeWidth={1.75} />
              </div>
              <div className="flex min-w-0 flex-1 flex-col">
                <span className="st-label">{t("settings.referral")}</span>
                <span className="ink-meta">
                  {t("settings.referral.desc")}
                </span>
                <span className="ink-meta mt-1 text-[var(--fg-2)]">
                  {t("settings.referral.reward_hint")}
                </span>
              </div>
            </div>
            <div className="st-referral">
              <span className="st-referral__code">
                {referralCode || "......"}
              </span>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => void handleCopyReferral()}
                  className="st-action"
                >
                  {referralCopied ? t("settings.referral.copied") : t("settings.referral.copy")}
                </button>
                <span className="text-xs text-[var(--fg-3)]" aria-hidden>·</span>
                <button
                  type="button"
                  onClick={() => void handleShareReferral()}
                  className="st-action"
                >
                  {t("settings.referral.share")}
                </button>
              </div>
            </div>
          </div>
        </section>

        <div className="mb-4 mt-8 text-center">
          <p className="ink-meta">{t("settings.version")}</p>
        </div>
      </main>
      <MotionDialog
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        labelledBy="logout-confirm-title"
        panelClassName="st-dialog w-full max-w-sm"
        footer={
          <div className="flex gap-2 px-5 pb-5">
            <button
              type="button"
              className="touch-44 ink-button flex-1"
              onClick={() => setLogoutOpen(false)}
            >
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="touch-44 ink-button ink-button--primary flex-1"
              disabled={logoutLoading}
              onClick={() => void handleLogout()}
            >
              {t("settings.logout")}
            </button>
          </div>
        }
      >
        <div className="px-5 pb-2 pt-5">
          <h2 id="logout-confirm-title" className="ink-title st-dialog__title">
            {t("settings.logout.confirm_title")}
          </h2>
          <p className="ink-label mt-2">{t("settings.logout.confirm_body")}</p>
        </div>
      </MotionDialog>
    </div>
  );
}
