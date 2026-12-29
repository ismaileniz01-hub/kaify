"use client";

import { useEffect, useState } from "react";
import { Search, X } from "lucide-react";
import { SUPPORT_EMAIL } from "@/lib/legal/constants";
import { QuestionList } from "../QuestionList";
import { SiteFooter } from "../SiteFooter";
import { SiteNav } from "../SiteNav";
import { useLang } from "./texts";
import { HELP_FACTS, helpQuestions } from "./topics";

/** Lower case without accents, so "ucret" finds "ücret" and "IPTAL" finds "iptal". */
function fold(text: string, lang: string): string {
  return text.toLocaleLowerCase(lang).normalize("NFD").replace(/\p{M}/gu, "").replace(/ı/g, "i");
}

/** The topic at the top of the window, for the list beside the answers. */
function useCurrentTopic(ids: string): string {
  const [current, setCurrent] = useState("");
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => entries.forEach((entry) => entry.isIntersecting && setCurrent(entry.target.id)),
      { rootMargin: "-18% 0px -76% 0px" },
    );
    for (const id of ids.split(" ")) {
      const topic = document.getElementById(id);
      if (topic) watcher.observe(topic);
    }
    return () => watcher.disconnect();
  }, [ids]);
  return current;
}

export function HelpPage() {
  const { t, lang } = useLang();
  const [query, setQuery] = useState("");

  const words = fold(query, lang).split(/\s+/).filter(Boolean);
  const topics = helpQuestions(t)
    .map((topic) => ({
      ...topic,
      items: topic.items.filter(({ q, a }) => {
        const text = fold(`${q} ${a}`, lang);
        return words.every((word) => text.includes(word));
      }),
    }))
    .filter((topic) => topic.items.length > 0);
  const count = topics.reduce((sum, topic) => sum + topic.items.length, 0);
  const current = useCurrentTopic(topics.map((topic) => topic.id).join(" "));

  // A link to one answer, for example /help#plans-2, opens it.
  useEffect(() => {
    const openLinked = () => {
      const answer = document.getElementById(window.location.hash.slice(1));
      if (!(answer instanceof HTMLDetailsElement)) return;
      answer.open = true;
      answer.scrollIntoView({ block: "center" });
    };
    openLinked();
    window.addEventListener("hashchange", openLinked);
    return () => window.removeEventListener("hashchange", openLinked);
  }, []);

  return (
    <div className="site">
      <SiteNav page="help" />
      <main id="main-content" tabIndex={-1}>
        <section className="s-top s-help__top">
          <div className="s-wrap">
            <h1 className="s-h1">{t("help.title")}</h1>
            <img
              src="/site/team/kai-show.webp"
              width={480}
              height={475}
              alt=""
              fetchPriority="high"
              decoding="async"
            />
            <p className="s-lead">{t("help.body")}</p>
            <form role="search" className="s-search" onSubmit={(event) => event.preventDefault()}>
              <Search size={22} aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                aria-label={t("help.search")}
                placeholder={t("help.search")}
                autoComplete="off"
                enterKeyHint="search"
              />
              {query ? (
                <button type="button" aria-label={t("help.clear")} onClick={() => setQuery("")}>
                  <X size={20} aria-hidden />
                </button>
              ) : null}
            </form>
          </div>
        </section>

        <div className="s-wrap s-help">
          <nav aria-label={t("help.topics")} className="s-help__topics">
            {topics.map((topic) => (
              <a key={topic.id} href={`#${topic.id}`} aria-current={topic.id === current ? "true" : undefined}>
                {topic.title}
              </a>
            ))}
          </nav>
          <div className="s-help__answers">
            <p role="status" className="s-small">
              {words.length === 0
                ? ""
                : count
                  ? t("help.count", { n: count })
                  : t("help.none", { query: query.trim() })}
            </p>
            {topics.map((topic) => (
              <section key={topic.id} id={topic.id}>
                <h2 className="s-h3">{topic.title}</h2>
                <QuestionList items={topic.items} />
              </section>
            ))}
            <section className="s-help__contact">
              <h2 className="s-h3">{t("help.contact.title")}</h2>
              <p>{t("help.contact.body", HELP_FACTS)}</p>
              <a href={`mailto:${SUPPORT_EMAIL}`} className="s-btn">
                {t("help.contact.cta")}
              </a>
            </section>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
