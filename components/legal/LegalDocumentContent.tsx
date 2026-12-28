"use client";

import type { LegalDocument } from "@/lib/legal/documents/types";
import { useLang } from "@/lib/lang-context";

type LegalDocumentContentProps = {
  document: LegalDocument;
  /** K-082: language the document is written in (not the UI language). */
  lang?: "en" | "tr";
};

export function LegalDocumentContent({ document, lang = "en" }: LegalDocumentContentProps) {
  const { t } = useLang();

  return (
    <article lang={lang} className="lg-doc">
      <p className="lg-date">{document.subtitle}</p>
      {document.intro ? <p className="lg-lead">{document.intro}</p> : null}
      <nav aria-label={t("legal.contents")} className="lg-contents">
        <p>{t("legal.contents")}</p>
        <ul>
          {document.sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`}>{section.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      {document.sections.map((section) => (
        <section key={section.id} id={section.id}>
          <h2>{section.title}</h2>
          {section.blocks.map((block, index) =>
            block.type === "p" ? (
              <p key={index}>{block.text}</p>
            ) : (
              <ul key={index}>
                {block.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            ),
          )}
        </section>
      ))}
      {document.footer ? <p className="lg-date">{document.footer}</p> : null}
    </article>
  );
}
