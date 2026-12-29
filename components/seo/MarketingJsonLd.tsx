import { PRICING_PLANS } from "@/lib/marketing/pricing-plans";
import { seoCanonicalOrigin } from "@/lib/seo/origin";

/** JSON-LD is data, not executed script — CSP does not apply, no nonce needed. */
export function MarketingJsonLd() {
  const origin = seoCanonicalOrigin();
  const orgId = `${origin}/#organization`;
  const appId = `${origin}/#app`;
  // Rich, explicit entity data helps Google and AI assistants (ChatGPT, Gemini,
  // Perplexity) understand and cite what Kaify Ai is. Keep in sync with /llms.txt.
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "Organization",
        "@id": orgId,
        name: "Kaify Ai",
        legalName: "Kaify Ai",
        url: origin,
        logo: `${origin}/icons/icon-512.png`,
        description:
          "Kaify Ai makes an AI fitness coaching app with four AI coaches for training, nutrition, body progress and motivation who share one memory.",
      },
      {
        "@type": "WebSite",
        "@id": `${origin}/#website`,
        name: "Kaify Ai",
        url: origin,
        inLanguage: "en",
        publisher: { "@id": orgId },
      },
      {
        "@type": "SoftwareApplication",
        "@id": appId,
        name: "Kaify Ai",
        alternateName: "Kaify",
        url: origin,
        image: `${origin}/icons/icon-512.png`,
        description:
          "AI fitness coaching app with four AI coaches: Alex plans your training, Maya your food, Leo follows your body progress from photos and Kai, a dragon, keeps you going. What you tell one of them reaches the others.",
        applicationCategory: "HealthApplication",
        applicationSubCategory: "Fitness coaching",
        operatingSystem: "Any device with a web browser",
        publisher: { "@id": orgId },
        featureList: [
          "Workout plans for your equipment, time and injuries",
          "Calories and macros from a meal photo or a sentence",
          "Muscle group scores from a body photo, compared with the last one",
          "Weekly Team Chat with all four coaches (Pro and Premium)",
          "110 exercises with moving demos and written steps",
          "Progress by day, week and month",
          "Streaks, gems and a dragon companion who grows with you",
          "Answers in 54 languages",
        ],
        offers: {
          "@type": "AggregateOffer",
          lowPrice: "14.99",
          highPrice: "34.99",
          priceCurrency: "USD",
          offerCount: PRICING_PLANS.length,
          url: `${origin}/pricing`,
          offers: PRICING_PLANS.map((plan) => ({
            "@type": "Offer",
            name: `Kaify Ai ${plan.name}, monthly`,
            price: plan.priceMonthly.toFixed(2),
            priceCurrency: "USD",
            url: `${origin}/pricing`,
          })),
        },
      },
    ],
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data) }}
    />
  );
}
