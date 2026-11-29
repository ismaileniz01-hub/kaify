import { Suspense } from "react";
import { CheckoutPage } from "@/components/checkout/CheckoutPage";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Checkout — Kaify Ai",
  description: "Choose your Kaify Ai plan and continue to secure payment.",
  path: "/checkout",
  index: false,
});

export default function CheckoutRoute() {
  return (
    <Suspense fallback={<div className="min-h-dvh bg-[#07050d]" />}>
      <CheckoutPage />
    </Suspense>
  );
}
