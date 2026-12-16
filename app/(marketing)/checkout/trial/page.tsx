import { TrialCheckout } from "@/components/checkout/TrialCheckout";
import { TRIAL_DAYS } from "@/lib/billing/trial";
import { publicPageMetadata } from "@/lib/seo/metadata";

// Served with the per-request nonce CSP, so it must render per request.
export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata({
  title: `${TRIAL_DAYS}-day trial — Kaify Ai`,
  description: `Try Kaify Ai for ${TRIAL_DAYS} days.`,
  path: "/checkout/trial",
  index: false,
});

export default function TrialCheckoutRoute() {
  return <TrialCheckout />;
}
