import { formatTierLabel } from "@/lib/billing/tier-labels";

/** "Pro", or "No plan" for an account that has never paid. */
export function tierLabel(tier: string | null, t: (key: string) => string): string {
  return tier ? formatTierLabel(tier) : t("admin.user.no_plan");
}
