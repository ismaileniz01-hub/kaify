import { PaidPage } from "@/components/checkout/PaidPage";
import { CHECKOUT_DONE_PATH } from "@/lib/auth/post-auth-redirect";
import { publicPageMetadata } from "@/lib/seo/metadata";

// Served with the per-request nonce CSP, so it must render per request.
export const dynamic = "force-dynamic";

export const metadata = publicPageMetadata({
  title: "Your plan — Kaify Ai",
  description: "Your payment and your plan.",
  path: CHECKOUT_DONE_PATH,
  index: false,
});

export default function CheckoutDoneRoute() {
  return <PaidPage />;
}
