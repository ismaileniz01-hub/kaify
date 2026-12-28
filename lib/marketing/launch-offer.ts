import type { PlanId } from "./pricing-plans";

export type LaunchOffer = {
  /** Last day of the launch prices, YYYY-MM-DD. */
  until: string;
  /** What a month costs from the day after, in US dollars. */
  after: Record<PlanId, number>;
};

/**
 * A launch price with an end date, shown on every plan. `null` = no offer.
 *
 * Switch it on only when the higher prices really start on that day (in Creem
 * and in PRICING_PLANS). A crossed-out or "later" price that nobody ever pays
 * is a misleading price in Türkiye, the EU and the US.
 */
export const LAUNCH_OFFER: LaunchOffer | null = null;
