/** The page each kind of notification is about; home for everything else. */
const PATHS: Record<string, string> = {
  "notif.streak_risk.title": "/streak",
  "notif.streak_milestone.title": "/streak",
  "notif.freezie_earned.title": "/streak",
  "notif.weekly_summary.title": "/analytics",
  "notif.coach_first.title": "/chat/kai",
  "notif.support_reply.title": "/settings/contact",
  "notif.support_new.title": "/admin/support",
};

export const NOTIFICATION_HOME = "/welcome";

export function notificationPath(titleKey: string | null | undefined): string {
  return (titleKey && PATHS[titleKey]) || NOTIFICATION_HOME;
}
