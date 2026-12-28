import { TrustPage } from "@/components/site/help/TrustPage";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Safety and Your Data — Kaify Ai",
  description:
    "What Kaify keeps and what it doesn't, which companies work with your data, how long it stays and what the AI coaches will not do.",
  path: "/trust",
});

export default function TrustRoute() {
  return <TrustPage />;
}
