"use client";

import { BellRing, Droplets, Flame, MessageCircle, Moon, PartyPopper, CalendarCheck } from "lucide-react";
import { useState } from "react";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { usePushToggle } from "@/components/notifications/use-push-toggle";
import {
  SettingsGroup,
  SettingsPage,
  SettingsRow,
  SettingsSwitch,
  type Tone,
} from "@/components/settings/SettingsKit";
import { useUserSettings } from "@/components/settings/use-user-settings";
import { formatTime } from "@/lib/i18n/format";
import { useLang } from "@/lib/lang-context";
import { useNativeApp } from "@/lib/native/platform";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const QUIET_DEFAULT = { quietHoursStart: 23, quietHoursEnd: 8 };

const REMINDERS = [
  { id: "workoutReminders", icon: Flame, tone: "ember", key: "settings.workout" },
  { id: "waterReminder", icon: Droplets, tone: "leo", key: "settings.water" },
  { id: "notifyWeekly", icon: CalendarCheck, tone: "kai", key: "settings.notify_weekly" },
  { id: "notifyPraise", icon: PartyPopper, tone: "gold", key: "settings.notify_praise" },
  { id: "notifyCoachFirst", icon: MessageCircle, tone: "maya", key: "settings.coach_first" },
] as const satisfies readonly { id: string; icon: typeof Flame; tone: Tone; key: string }[];

export default function NotificationSettingsPage() {
  const { t, lang } = useLang();
  const native = useNativeApp();
  const push = usePushToggle();
  const { settings, save, saved, error, dismissError, retry } = useUserSettings();
  const [asking, setAsking] = useState(false);

  const hourLabel = (hour: number) => formatTime(new Date(2026, 0, 1, hour), lang);
  const quietOn = settings?.quietHoursStart != null && settings.quietHoursEnd != null;

  const pushHint =
    push.state === "denied"
      ? t(native ? "notif.push.denied_native" : "notif.push.denied")
      : push.state === "unsupported"
        ? t("settings.push.unsupported")
        : push.state === "on"
          ? t("notif.push.enabled_desc")
          : t(native ? "notif.push.enable_desc_native" : "notif.push.enable_desc");

  return (
    <SettingsPage
      title={t("settings.notifications")}
      error={error}
      onDismissError={dismissError}
      onRetry={retry}
    >
      <SettingsGroup index={0} tone={push.state === "on" ? "maya" : "kai"}>
        <SettingsRow
          icon={BellRing}
          tone={push.state === "on" ? "maya" : push.state === "denied" ? "alex" : "kai"}
          label={t("settings.push.phone")}
          hint={pushHint}
          control={
            <SettingsSwitch
              label={t("settings.push.phone")}
              checked={push.state === "on"}
              disabled={push.state !== "on" && push.state !== "off"}
              onChange={(next) => {
                if (!next) void push.disable();
                else if (push.hasConsent) void push.enable();
                else setAsking(true);
              }}
            />
          }
        />
      </SettingsGroup>

      <SettingsGroup
        title={t("settings.reminders")}
        index={1}
        note={push.state === "on" || push.state === "loading" ? null : t("settings.reminders.bell_only")}
      >
        {REMINDERS.map((item) => {
          const value = settings?.[item.id];
          // Kai's first messages exist only once the database has their setting.
          if (item.id === "notifyCoachFirst" && settings && value == null) return null;
          return (
            <SettingsRow
              key={item.id}
              icon={item.icon}
              tone={item.tone}
              label={t(item.key)}
              hint={t(`${item.key}.desc` as "settings.workout.desc")}
              saved={saved === item.id}
              control={
                <SettingsSwitch
                  label={t(item.key)}
                  checked={Boolean(value)}
                  disabled={!settings}
                  onChange={(next) => void save(item.id, { [item.id]: next })}
                />
              }
            />
          );
        })}
      </SettingsGroup>

      <SettingsGroup title={t("settings.quiet")} index={2}>
        <SettingsRow
          icon={Moon}
          tone="kai"
          label={t("settings.quiet.label")}
          hint={
            quietOn
              ? t("settings.quiet.on", {
                  start: hourLabel(settings.quietHoursStart as number),
                  end: hourLabel(settings.quietHoursEnd as number),
                })
              : t("settings.quiet.off")
          }
          saved={saved === "quiet"}
          control={
            <SettingsSwitch
              label={t("settings.quiet.label")}
              checked={quietOn}
              disabled={!settings}
              onChange={(next) =>
                void save("quiet", next ? QUIET_DEFAULT : { quietHoursStart: null, quietHoursEnd: null })
              }
            />
          }
        />
        <div className="st-reveal" data-open={quietOn} inert={!quietOn}>
          <div className="st-reveal__inner">
            <div className="st-hours">
              {(["quietHoursStart", "quietHoursEnd"] as const).map((field) => (
                <label key={field}>
                  <span className="ink-meta">
                    {t(field === "quietHoursStart" ? "settings.quiet.from" : "settings.quiet.to")}
                  </span>
                  <select
                    className="st-select"
                    value={settings?.[field] ?? QUIET_DEFAULT[field]}
                    onChange={(event) => void save("quiet", { [field]: Number(event.target.value) })}
                  >
                    {HOURS.map((hour) => (
                      <option
                        key={hour}
                        value={hour}
                        // Equal hours would mean no quiet time at all.
                        disabled={
                          hour ===
                          settings?.[field === "quietHoursStart" ? "quietHoursEnd" : "quietHoursStart"]
                        }
                      >
                        {hourLabel(hour)}
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
          </div>
        </div>
      </SettingsGroup>

      <MotionDialog
        open={asking}
        onClose={() => setAsking(false)}
        variant="sheet"
        labelledBy="push-consent-title"
        panelClassName="st-sheet w-full max-w-md"
        footer={
          <div className="flex gap-2 px-5 pb-5">
            <button type="button" className="ink-button flex-1" onClick={() => setAsking(false)}>
              {t("common.cancel")}
            </button>
            <button
              type="button"
              className="ink-button ink-button--primary flex-1"
              onClick={() => {
                setAsking(false);
                void push.enable();
              }}
            >
              {t("settings.push.agree")}
            </button>
          </div>
        }
      >
        <div className="st-ask">
          <span className="st-icon st-icon--big" data-tone="ember" aria-hidden>
            <BellRing className="h-5 w-5" strokeWidth={1.9} />
          </span>
          <h2 id="push-consent-title" className="ink-title st-dialog__title">
            {t("notif.push.enable_title")}
          </h2>
          <p className="ink-label">{t("notif.push.consent_checkbox")}</p>
        </div>
      </MotionDialog>
    </SettingsPage>
  );
}
