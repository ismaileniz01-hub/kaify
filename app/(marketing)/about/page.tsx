import { AboutPage } from "@/components/site/help/AboutPage";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "About Us — Kaify Ai",
  description:
    "Why Kaify Ai is a team of AI coaches, the four rules we don't break and how to reach us in Adana, Türkiye.",
  path: "/about",
});

export default function AboutRoute() {
  return <AboutPage />;
}
