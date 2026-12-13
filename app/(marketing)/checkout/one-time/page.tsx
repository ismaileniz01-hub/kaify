import { OneTimeCheckout } from "@/components/checkout/OneTimeCheckout";
import { publicPageMetadata } from "@/lib/seo/metadata";

// Served with the per-request nonce CSP, so it must render per request.
export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata({
  title: "Lifetime Premium — Kaify Ai",
  description: "Continue to secure one-time payment.",
  path: "/checkout/one-time",
  index: false,
});

export default function OneTimeCheckoutRoute() {
  return <OneTimeCheckout />;
}
