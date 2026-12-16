import { TrialCheckout } from "@/components/checkout/TrialCheckout";
import { publicPageMetadata } from "@/lib/seo/metadata";

// Served with the per-request nonce CSP, so it must render per request.
export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata({
  title: "7-day trial — Kaify Ai",
  description: "Try Kaify Ai for 7 days.",
  path: "/checkout/trial",
  index: false,
});

export default function TrialCheckoutRoute() {
  return <TrialCheckout />;
}
