import { Suspense } from "react";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { CheckoutWaiting } from "@/components/checkout/CheckoutTop";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Checkout — Kaify Ai",
  description: "Choose your Kaify Ai plan and continue to secure payment.",
  path: "/checkout",
  index: false,
});

export default function CheckoutRoute() {
  return (
    <Suspense fallback={<CheckoutWaiting />}>
      <CheckoutPage />
    </Suspense>
  );
}
