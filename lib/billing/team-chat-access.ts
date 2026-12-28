import type { SubscriptionTier } from "@/lib/types/database.types";

/** Team Chat is part of Pro and Premium from the first day; Essential and the trial do not have it. */
export function canUseTeamChat(tier: SubscriptionTier | string | null | undefined): boolean {
  return tier === "pro" || tier === "premium_max";
}
