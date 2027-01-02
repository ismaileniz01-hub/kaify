"use client";

import { useId, useState } from "react";
import {
  Bot,
  CalendarClock,
  Camera,
  Flame,
  Gauge,
  Globe,
  House,
  Plus,
  ShieldCheck,
  Sparkles,
  Undo2,
  UserRound,
  Users,
  Utensils,
} from "lucide-react";
import { useLang } from "@/lib/lang-context";

/** Question numbers in reading order; the first ones are open to view, the rest behind a button. */
const FAQ_ITEMS = [
  { n: 1, accent: "#b48cff", Icon: Sparkles },
  { n: 6, accent: "#7cc4ff", Icon: Bot },
  { n: 10, accent: "#ffc861", Icon: CalendarClock },
  { n: 11, accent: "#ff8a3d", Icon: Undo2 },
  { n: 9, accent: "#3ddc97", Icon: ShieldCheck },
  { n: 7, accent: "#ff7a80", Icon: House },
  { n: 2, accent: "#7cc4ff", Icon: UserRound },
  { n: 3, accent: "#3ddc97", Icon: Camera },
  { n: 4, accent: "#5aa9ff", Icon: Users },
  { n: 5, accent: "#ff8a3d", Icon: Flame },
  { n: 8, accent: "#3ddc97", Icon: Utensils },
  { n: 13, accent: "#b48cff", Icon: Gauge },
  { n: 12, accent: "#5aa9ff", Icon: Globe },
].map((item) => ({ ...item, qKey: `landing.faq.q${item.n}`, aKey: `landing.faq.a${item.n}` }));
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
