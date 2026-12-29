"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  CheckCheck,
  Droplet,
  Flame,
  Snowflake,
  Sparkles,
  Star,
  Trophy,
  X,
  type LucideIcon,
} from "lucide-react";
import { useLang } from "@/lib/lang-context";
import { hapticSelection } from "@/lib/native/haptics";
import { formatRelativeShort } from "@/lib/i18n/format";
import { useNotifications } from "@/lib/notification-context";
import { PushToggle } from "@/components/notifications/PushToggle";
import { MotionDialog } from "@/components/ui/MotionDialog";
import { useToast } from "@/components/ui/ToastProvider";
import { visualFor } from "@/lib/notifications/config";
import { NOTIFICATION_HOME, notificationPath } from "@/lib/notifications/path";
import type { NotificationDTO } from "@/lib/services/notifications.service";
import type { NotificationType } from "@/lib/types/database.types";
import { PremiumImage } from "@/components/ui/PremiumImage";

const TYPE_ICON: Record<NotificationType, LucideIcon> = {
  streak_risk: Flame,
  streak_milestone: Trophy,
  kai_level_up: Sparkles,
  freezie_earned: Snowflake,
  badge: Award,
  weekly_summary: BarChart3,
  water_reminder: Droplet,
  praise: Star,
  system: Bell,
};

function NotificationCard({
  item,
  index,
  onClick,
}: {
  item: NotificationDTO;
  index: number;
  onClick: () => void;
}) {
  const { t, lang } = useLang();
  const visual = visualFor(item.type);
  const Icon = TYPE_ICON[item.type] ?? Bell;
  const color = visual.color;
  const params = (item.params ?? {}) as Record<string, string | number>;

  const title = item.title ?? (item.titleKey ? t(item.titleKey, params) : "");
  const body = item.body ?? (item.bodyKey ? t(item.bodyKey, params) : "");

  return (
    <button
      type="button"
      onClick={onClick}
      className={`ink-enter nc-item group flex w-full items-start gap-3 text-left${item.read ? "" : " nc-item--unread"}`}
      style={{ "--i": Math.min(index, 8) } as CSSProperties}
    >
      <div className="relative h-12 w-12 shrink-0">
        <span
          className="absolute inset-0 rounded-full p-[2px]"
          style={{ background: item.read ? "var(--ink-line-strong)" : color }}
        >
          <PremiumImage
            src={visual.avatar}
            alt={visual.from}
            width={48}
            height={48}
            className="h-full w-full rounded-full object-cover"
            style={{ background: "#0a0a0a" }}
          />
        </span>
        <span
          className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full ring-2 ring-[var(--ink-1)]"
          style={{ background: color }}
        >
          <Icon className="h-3 w-3 text-white" strokeWidth={2.5} />
        </span>
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex items-start justify-between gap-2">
          <p className="text-sm font-semibold leading-snug text-[var(--fg-1)]">{title}</p>
          <span className="ink-meta shrink-0">
            {formatRelativeShort(item.createdAt, lang, t)}
          </span>
        </div>
        <p className="mt-0.5 text-[11px] font-medium" style={{ color }}>
          {visual.from}
        </p>
        <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-[var(--fg-2)]">{body}</p>
      </div>

      {!item.read && (
        <span
          className="mt-1.5 h-2 w-2 shrink-0 rounded-full"
          style={{ background: color }}
        />
      )}
    </button>
  );
}

function NotificationPanel({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { t } = useLang();
  const { notifications, unreadCount, loading, markAllRead, markRead, refresh } =
    useNotifications();
  const { toast } = useToast();
  const router = useRouter();

  useEffect(() => {
    if (open) void refresh();
  }, [open, refresh]);

  const handleMarkAllRead = async () => {
    await markAllRead();
    toast({ title: t("notif.mark_all_success"), tone: "success" });
  };

  return (
    <MotionDialog
      open={open}
      onClose={onClose}
      labelledBy="notif-panel-title"
      fullBleed
      className="z-[200] bg-black/70"
      panelClassName="notif-panel relative flex h-[100dvh] w-full max-w-[420px] flex-col overflow-hidden shadow-2xl"
    >
      <div
        className="flex min-h-0 flex-1 flex-col"
      >
        {/* Header */}
        <div className="relative shrink-0 border-b border-[var(--ink-line)] px-4 pb-4 pt-[calc(var(--safe-top)+0.75rem)]">
          <div className="relative flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 id="notif-panel-title" className="ink-title">
                  {t("notif.title")}
                </h2>
              </div>
              <p className="ink-label mt-1">{t("notif.panel.subtitle")}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("nav.back")}
                          className="touch-44 ink-icon-button min-h-11 min-w-11"
            >
              <X className="h-4 w-4" strokeWidth={2} />
            </button>
          </div>

          <div className="relative mt-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="ink-meta">{t("notif.panel.total")}</span>
              <span className="ink-figure ink-figure--sm">{notifications.length}</span>
              {unreadCount > 0 && (
                <>
                  <span className="text-[var(--fg-3)]" aria-hidden>·</span>
                  <span className="ink-meta text-[var(--accent)]">
                    {t("notif.panel.unread", { count: unreadCount })}
                  </span>
                </>
              )}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => void handleMarkAllRead()}
                className="ink-button px-3 text-xs"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                {t("notif.mark_all_read")}
              </button>
            )}
          </div>
        </div>

        <div className="shrink-0 border-b border-[var(--ink-line)] pb-2">
          <PushToggle />
        </div>

        {/* List */}
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-4 pb-[calc(var(--safe-bottom)+1rem)]">
          {loading && notifications.length === 0 ? (
            <div className="space-y-3 py-4">
              {[0, 1, 2].map((i) => (
                <div key={i} className="ink-skeleton h-20" aria-hidden />
              ))}
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-4 py-24 text-center">
              <div className="flex h-14 w-14 items-center justify-center rounded-[var(--r-card)] border border-[var(--ink-line)] bg-[var(--ink-2)]">
                <Bell className="h-6 w-6 text-[var(--fg-3)]" strokeWidth={1.75} />
              </div>
              <div>
                <p className="ink-heading">{t("notif.empty.title")}</p>
                <p className="ink-label mx-auto mt-2 max-w-[260px]">
                  {t("notif.empty.subtitle")}
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 pb-6">
              {notifications.map((item, index) => (
                <NotificationCard
                  key={item.id}
                  item={item}
                  index={index}
                  onClick={() => {
                    void markRead(item.id);
                    const path = notificationPath(item.titleKey);
                    if (path === NOTIFICATION_HOME) return;
                    onClose();
                    router.push(path);
                  }}
                />
              ))}
            </div>
          )}
        </div>
      </div>
    </MotionDialog>
  );
}

/** Bell button + full-screen notification panel (portaled to body). */
export function NotificationCenter() {
  const { t } = useLang();
  const { unreadCount } = useNotifications();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  return (
    <>
      <button
        type="button"
        onClick={() => {
          void hapticSelection();
          setOpen(true);
        }}
        aria-label={t("notif.title")}
        className="app-header__action relative"
      >
        <Bell className="h-4 w-4" strokeWidth={2} />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--accent)] px-1 text-[9px] font-semibold text-[var(--ink-0)] ring-2 ring-[var(--ink-0)]">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {mounted &&
        createPortal(
          <NotificationPanel open={open} onClose={() => setOpen(false)} />,
          document.body,
        )}
    </>
  );
}
