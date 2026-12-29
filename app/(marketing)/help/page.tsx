import { HelpJsonLd } from "@/components/seo/HelpJsonLd";
import { HelpPage } from "@/components/site/help/HelpPage";
import { publicPageMetadata } from "@/lib/seo/metadata";

export const metadata = publicPageMetadata({
  title: "Help Center — Kaify Ai",
  description:
    "Answers about the coaches, workouts, meals, body photos, plans, payment, your account and your data. Not here? A person writes back.",
  path: "/help",
});

export default function HelpRoute() {
  return (
    <>
      <HelpJsonLd />
      <HelpPage />
    </>
  );
}
