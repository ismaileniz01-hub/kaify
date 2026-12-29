import { PricingPage } from "@/components/site/pricing/PricingPage";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Pricing and Plans — Kaify Ai",
  description:
    "Essential, Pro and Premium from $14.99 a month, 20% less with yearly billing. Every plan has all four coaches. Cancel at any time, or try it 3 days for $1.99.",
  path: "/pricing",
});

/** Public indexable pricing — static HTML so SEO tags sit in the first head. */
export default function PricingRoute() {
  return <PricingPage />;
}
