"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useSessionAuth } from "./session-context";
import { apiGet, apiPatch } from "./api/client";
import type {
  NotificationDTO,
  NotificationListDTO,
} from "./services/notifications.service";
import { playNotificationChime } from "./notifications/sound";
import {
  readCachedUnreadCount,
  writeCachedUnreadCount,
} from "./session/home-paint-cache";

type NotificationContextValue = {
  notifications: NotificationDTO[];
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
  markRead: (id: string) => Promise<void>;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);

const POLL_INTERVAL_MS = 60_000;

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { isAuthenticated, isLoading } = useSessionAuth();
  const [notifications, setNotifications] = useState<NotificationDTO[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const inFlight = useRef(false);
  const knownIds = useRef<Set<string>>(new Set());
  const hasPrimed = useRef(false);
  const paintedUnread = useRef(false);
  const lastSignature = useRef("");

  useLayoutEffect(() => {
    if (!isAuthenticated || paintedUnread.current) return;
    paintedUnread.current = true;
    const cached = readCachedUnreadCount();
    if (cached > 0) setUnreadCount(cached);
  }, [isAuthenticated]);

  const refresh = useCallback(async () => {
    if (!isAuthenticated || inFlight.current) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") {
      return;
    }
    inFlight.current = true;
    // K-123: only the first load shows a spinner; a background poll that finds
    // nothing new changes no state, so no consumer re-renders every minute.
    const firstLoad = !hasPrimed.current;
    if (firstLoad) setLoading(true);
    try {
      const res = await apiGet<NotificationListDTO>("/api/notifications");
      const incomingIds = new Set(res.items.map((n) => n.id));
      const hasNew =
        hasPrimed.current &&
        res.items.some((n) => !knownIds.current.has(n.id) && !n.read);

      const signature = `${res.unreadCount}|${res.items.map((n) => `${n.id}:${n.read ? 1 : 0}`).join(",")}`;
      if (signature !== lastSignature.current) {
        lastSignature.current = signature;
        setNotifications(res.items);
        setUnreadCount(res.unreadCount);
        writeCachedUnreadCount(res.unreadCount);
      }
      knownIds.current = incomingIds;
      hasPrimed.current = true;

      if (hasNew) {
        playNotificationChime();
      }
    } catch {
      // Silent: notifications are non-critical; keep last known state.
    } finally {
      if (firstLoad) setLoading(false);
      inFlight.current = false;
    }
  }, [isAuthenticated]);

  // Initial load + polling while authenticated and tab visible.
  useEffect(() => {
    if (!isAuthenticated) {
      // Stay quiet while bootstrap is still deciding. Clearing here would
      // wipe the cached badge in the same turn the paint applies it.
      if (isLoading) return;
      setNotifications([]);
      setUnreadCount(0);
      knownIds.current = new Set();
      hasPrimed.current = false;
      paintedUnread.current = false;
      lastSignature.current = "";
      return;
    }
    // The unread badge is painted from cache. The list request waits until
    // /api/session finishes so it does not compete with the open path.
    if (isLoading) return;
    void refresh();
    const timer = setInterval(() => void refresh(), POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [isAuthenticated, isLoading, refresh]);

  const markAllRead = useCallback(async () => {
    if (unreadCount === 0) return;
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
    setUnreadCount(0);
    try {
      await apiPatch("/api/notifications", {});
    } catch {
      void refresh();
    }
  }, [unreadCount, refresh]);

  const markRead = useCallback(
    async (id: string) => {
      let wasUnread = false;
      setNotifications((prev) =>
        prev.map((n) => {
          if (n.id === id && !n.read) {
            wasUnread = true;
            return { ...n, read: true };
          }
          return n;
        }),
      );
      if (!wasUnread) return;
      setUnreadCount((c) => Math.max(0, c - 1));
      try {
        await apiPatch("/api/notifications", { ids: [id] });
      } catch {
        void refresh();
      }
    },
    [refresh],
  );

  // K-123: a stable value, so consumers re-render only when it changes.
  const value = useMemo(
    () => ({ notifications, unreadCount, loading, refresh, markAllRead, markRead }),
    [notifications, unreadCount, loading, refresh, markAllRead, markRead],
  );

  return (
    <NotificationContext.Provider value={value}>
      {children}
    </NotificationContext.Provider>
  );
}

export function useNotifications(): NotificationContextValue {
  const ctx = useContext(NotificationContext);
  if (!ctx) {
    throw new Error("useNotifications must be used within a NotificationProvider");
  }
  return ctx;
}
