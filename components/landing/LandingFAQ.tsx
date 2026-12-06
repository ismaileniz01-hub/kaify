"use client";

import { useId, useState } from "react";
import { Camera, Flame, Plus, Sparkles, UserRound, Users } from "lucide-react";
import { useLang } from "@/lib/lang-context";

const FAQ_ITEMS = [
  { qKey: "landing.faq.q1", aKey: "landing.faq.a1", accent: "#b48cff", Icon: Sparkles },
  { qKey: "landing.faq.q2", aKey: "landing.faq.a2", accent: "#7cc4ff", Icon: UserRound },
  { qKey: "landing.faq.q3", aKey: "landing.faq.a3", accent: "#3ddc97", Icon: Camera },
  { qKey: "landing.faq.q4", aKey: "landing.faq.a4", accent: "#5aa9ff", Icon: Users },
  { qKey: "landing.faq.q5", aKey: "landing.faq.a5", accent: "#ff8a3d", Icon: Flame },
] as const;

export function LandingFAQ() {
  const { t } = useLang();
  const baseId = useId();
  const [openIndex, setOpenIndex] = useState(-1);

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
                style={{ "--accent": item.accent } as React.CSSProperties}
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
                    <span className="home-faq-icon" aria-hidden>
                      <item.Icon className="h-4 w-4" strokeWidth={2.2} />
                    </span>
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
        </div>
      </div>
    </section>
  );
}
