"use client";

import { useId, useState } from "react";
import { Plus } from "lucide-react";
import { useLang } from "@/lib/lang-context";

/** Question numbers in reading order; the first ones are open to view, the rest behind a button. */
const FAQ_ITEMS = [1, 6, 10, 11, 9, 7, 2, 3, 4, 5, 8, 13, 12].map((n) => ({
  qKey: `landing.faq.q${n}`,
  aKey: `landing.faq.a${n}`,
}));
const FIRST_SHOWN = 6;

export function LandingFAQ() {
  const { t } = useLang();
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState(-1);
  const [showAll, setShowAll] = useState(false);

  const faqSchema = {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ_ITEMS.map((item) => ({
      "@type": "Question",
      name: t(item.qKey),
      acceptedAnswer: {
        "@type": "Answer",
        text: t(item.aKey),
      },
    })),
  };

  return (
    <section id="faq" className="home-section home-faq" aria-labelledby="home-faq-title">
      {/* JSON-LD is data, not executed script — CSP does not apply, no nonce needed. */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(faqSchema) }}
      />

      <div className="landing-container home-faq-grid">
        <header className="home-head home-faq-head" data-reveal>
          <p className="landing-label">{t("landing.faq.eyebrow")}</p>
          <h2 id="home-faq-title" className="landing-display home-h2">
            {t("landing.faq.headline")}{" "}
            <span className="home-h2-soft">{t("landing.faq.headline_accent")}</span>
          </h2>
          <p className="landing-lead">{t("landing.faq.description")}</p>
        </header>

        <div className="home-faq-list">
          {FAQ_ITEMS.map((item, i) => {
            const open = openIndex === i;
            const panelId = `${baseId}-panel-${i}`;
            const buttonId = `${baseId}-button-${i}`;

            return (
              <article
                key={item.qKey}
                className="home-faq-item"
                data-open={open}
                hidden={!showAll && i >= FIRST_SHOWN}
              >
                <h3 className="home-faq-heading">
                  <button
                    type="button"
                    id={buttonId}
                    className="home-faq-trigger"
                    aria-expanded={open}
                    aria-controls={panelId}
                    onClick={() => setOpenIndex(open ? -1 : i)}
                  >
                    <span className="home-faq-question">{t(item.qKey)}</span>
                    <Plus className="home-faq-toggle" aria-hidden />
                  </button>
                </h3>
                <div
                  id={panelId}
                  role="region"
                  aria-labelledby={buttonId}
                  className="home-faq-answer"
                  inert={!open}
                >
                  <div className="home-faq-answer-clip">
                    <p className="home-faq-answer-text">{t(item.aKey)}</p>
                  </div>
                </div>
              </article>
            );
          })}
          {!showAll && (
            <button type="button" className="home-faq-more" onClick={() => setShowAll(true)}>
              {t("landing.faq.more", { count: FAQ_ITEMS.length })}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
