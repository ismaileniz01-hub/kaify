import { helpQuestions } from "@/components/site/help/topics";
import en from "@/lib/lang/help/en.json";
import { interpolate } from "@/lib/i18n/dictionary";

/** The answers of the help centre for search engines, from the same texts. */
export function HelpJsonLd() {
  const texts: Record<string, string> = en;
  const data = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    inLanguage: "en",
    mainEntity: helpQuestions((key, vars) => interpolate(texts[key] ?? "", vars))
      .flatMap((topic) => topic.items)
      .map(({ q, a }) => ({
        "@type": "Question",
        name: q,
        acceptedAnswer: { "@type": "Answer", text: a },
      })),
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(data).replace(/</g, "\\u003c") }}
    />
  );
}
