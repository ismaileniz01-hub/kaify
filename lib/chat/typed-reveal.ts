"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { ContactId } from "@/lib/contacts";
import { splitChatInlineBold } from "@/lib/chat/inline-bold";

/**
 * A coach reply is written word by word, and every coach writes in their own
 * rhythm (the look of a word arriving is in app/styles/app/coach-writing.css).
 * The server often sends a whole reply at once, so the pace is set here and
 * not by the network.
 */
type Rhythm = {
  /** Milliseconds before the next group of words. */
  gap: number;
  /** Words that arrive together. */
  burst: number;
  /** Extra rest after a sentence. */
  rest: number;
};

export const COACH_RHYTHM: Record<ContactId, Rhythm> = {
  /** Commands: three words, a beat, three words. */
  alex: { gap: 190, burst: 3, rest: 170 },
  /** An even, soft flow. */
  maya: { gap: 68, burst: 1, rest: 150 },
  /** A steady scan that never stops. */
  leo: { gap: 46, burst: 1, rest: 0 },
  /** Two words hop in, and Kai catches their breath after a sentence. */
  kai: { gap: 125, burst: 2, rest: 210 },
};

/** Longer replies are written faster, so nobody waits for the end. */
const LONGEST_MS = 3200;

export type WrittenWord = {
  space: string;
  text: string;
  bold: boolean;
  /** May be moved as one block: false for long links and scripts without spaces. */
  block: boolean;
};

const NO_SPACES =
  /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

function pieces(word: string): string[] {
  if (!NO_SPACES.test(word) || typeof Intl.Segmenter !== "function") return [word];
  return Array.from(new Intl.Segmenter(undefined, { granularity: "word" }).segment(word), (s) => s.segment);
}

export function writtenWords(text: string): WrittenWord[] {
  const words: WrittenWord[] = [];
  let space = "";
  for (const segment of splitChatInlineBold(text)) {
    for (const [, gap, word] of segment.value.matchAll(/(\s*)(\S+|$)/gu)) {
      space += gap;
      if (!word) continue;
      for (const text of pieces(word)) {
        words.push({ space, text, bold: segment.type === "bold", block: word.length <= 24 && !NO_SPACES.test(word) });
        space = "";
      }
    }
  }
  return words;
}

/** The wait before word `index`, at normal speed. */
export function waitBefore(words: readonly WrittenWord[], index: number, coach: ContactId): number {
  if (index === 0) return 0;
  const { gap, burst, rest } = COACH_RHYTHM[coach];
  const sentence = /[.!?…。！？؟।]["'”’)]*$/u.test(words[index - 1]!.text) || words[index]!.space.includes("\n");
  return (index % burst === 0 ? gap : 0) + (sentence ? rest : 0);
}

function waitFrom(words: readonly WrittenWord[], from: number, coach: ContactId): number {
  let total = 0;
  for (let i = from; i < words.length; i += 1) total += waitBefore(words, i, coach);
  return total;
}

/** How long a coach needs to write this text. */
export function writingTimeMs(text: string, coach: ContactId): number {
  return Math.min(LONGEST_MS, waitFrom(writtenWords(text), 0, coach));
}

export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** The words of a reply and how many of them are on the page by now. */
export function useWriting(text: string, coach: ContactId, enabled: boolean): { words: WrittenWord[]; count: number } {
  const words = useMemo(() => (enabled ? writtenWords(text) : []), [text, enabled]);
  const [count, setCount] = useState(0);
  const countRef = useRef(0);
  // Kept between chunks of a streamed reply, or a pause would start over with each.
  const clock = useRef<{ last: number | null; saved: number }>({ last: null, saved: 0 });

  useEffect(() => {
    if (!enabled) return;
    const show = (next: number) => {
      countRef.current = next;
      setCount(next);
    };
    // Nobody is watching a hidden tab, and it gets no frames.
    const finish = () => show(words.length);
    if (prefersReducedMotion() || document.hidden) return finish();
    // The final text can be shorter than the one that was streamed.
    if (countRef.current > words.length) show(words.length);

    const speed = Math.max(1, waitFrom(words, countRef.current, coach) / LONGEST_MS);
    let frame = 0;
    const { current: time } = clock;
    const loop = (now: number) => {
      time.saved += time.last === null ? 0 : (now - time.last) * speed;
      time.last = now;
      let next = countRef.current;
      while (next < words.length) {
        const wait = waitBefore(words, next, coach);
        if (wait > time.saved) break;
        time.saved -= wait;
        next += 1;
      }
      if (next !== countRef.current) show(next);
      if (next < words.length) frame = requestAnimationFrame(loop);
      else clock.current = { last: null, saved: 0 };
    };
    const onHide = () => {
      if (!document.hidden) return;
      cancelAnimationFrame(frame);
      finish();
    };
    frame = requestAnimationFrame(loop);
    document.addEventListener("visibilitychange", onHide);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [words, coach, enabled]);

  return { words, count: Math.min(count, words.length) };
}
