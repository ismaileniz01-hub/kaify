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
    <article lang={lang} className="prose prose-invert max-w-none prose-headings:scroll-mt-24 prose-a:text-violet-300">
      <p className="text-sm text-zinc-400">{document.subtitle}</p>
      {document.intro ? (
        <p className="lead text-zinc-300">{document.intro}</p>
      ) : null}
      <nav aria-label={t("legal.contents")} className="not-prose mb-8 rounded-xl border border-white/10 bg-white/5 p-4">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-zinc-400">
          {t("legal.contents")}
        </p>
        <ul className="grid text-sm sm:gap-1 text-violet-300/90 sm:grid-cols-2">
          {document.sections.map((section) => (
            <li key={section.id}>
              <a href={`#${section.id}`} className="flex min-h-11 items-center sm:min-h-0">{section.title}</a>
            </li>
          ))}
        </ul>
      </nav>
      {document.sections.map((section) => (
        <section key={section.id} id={section.id} className="mb-10">
          <h2>{section.title}</h2>
          <div className="text-zinc-300 [&_p]:mb-3 [&_ul]:mb-3 [&_ul]:list-disc [&_ul]:ps-5">
            {section.blocks.map((block, index) => {
              if (block.type === "p") {
                return <p key={index}>{block.text}</p>;
              }
              return (
                <ul key={index}>
                  {block.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              );
            })}
          </div>
        </section>
      ))}
      {document.footer ? (
        <p className="text-sm text-zinc-400">{document.footer}</p>
      ) : null}
    </article>
  );
}
