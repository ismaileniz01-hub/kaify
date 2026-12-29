/**
 * Where the texts come from. The app dictionary (lib/lang/<code>.json) is always
 * there. Pages with many texts of their own (the public site, the help centre)
 * add theirs with registerTexts, so the app does not have to carry them.
 */
import { isPlaceholderCopy } from "@/lib/i18n/detect-lang";
import { isRtlLang, keepLeftToRight } from "@/lib/i18n/text-direction";

export type LangDict = Record<string, string>;

type Load = (code: string) => Promise<LangDict>;

type Source = { name: string; load: Load; texts: Map<string, LangDict>; loading: Map<string, Promise<void>> };

const sources: Source[] = [];
const listeners = new Set<() => void>();
const NONE: LangDict = {};

export function registerTexts(name: string, en: LangDict, load: Load): void {
  if (sources.some((source) => source.name === name)) return;
  sources.push({ name, load, texts: new Map([["en", en]]), loading: new Map() });
  listeners.forEach((listener) => listener());
}

/** Tells the listener when a page brings texts of its own. */
export function onTextsAdded(listener: () => void): () => void {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** One request per language and source; a failed one may be tried again. */
function loadFrom(source: Source, code: string): Promise<void> {
  if (source.texts.has(code)) return Promise.resolve();
  const running = source.loading.get(code);
  if (running) return running;
  const request = source.load(code).then((texts) => void source.texts.set(code, texts));
  source.loading.set(code, request);
  request.catch(() => source.loading.delete(code));
  return request;
}

export function hasTexts(code: string): boolean {
  return sources.every((source) => source.texts.has(code));
}

/** Fails only without the app dictionary; other missing texts are shown in English. */
export async function loadTexts(code: string): Promise<void> {
  const [app] = await Promise.allSettled(sources.map((source) => loadFrom(source, code)));
  if (app?.status === "rejected") throw app.reason;
}

export function sourceCount(): number {
  return sources.length;
}

function lookUp(code: string, key: string): string | undefined {
  for (const source of sources) {
    const text = (source.texts.get(code) ?? NONE)[key];
    if (!isPlaceholderCopy(text)) return text;
  }
  return undefined;
}

/** The text in this language, else in English; undefined when nobody knows the key. */
export function findText(code: string, key: string): string | undefined {
  if (code === "en") return lookUp("en", key);
  const english = lookUp("en", key);
  const text = lookUp(code, key) ?? english;
  // The app files hold the English text where a translation is missing, so compare the texts.
  return text !== undefined && text === english && isRtlLang(code) ? keepLeftToRight(text) : text;
}
