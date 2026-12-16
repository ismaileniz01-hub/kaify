import type { SubscriptionTier } from "@/lib/types/database.types";

const TIER_LABELS: Record<SubscriptionTier, string> = {
  trial: "Trial",
  essential: "Essential",
  pro: "Pro",
  premium_max: "Premium",
};

export function formatTierLabel(tier: string | null | undefined): string {
  if (!tier) return "—";
  if (tier in TIER_LABELS) {
    return TIER_LABELS[tier as SubscriptionTier];
  }
  return tier.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
