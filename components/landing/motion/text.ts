import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";

gsap.registerPlugin(SplitText, ScrambleTextPlugin);

/**
 * Type in motion: section headings arrive letter by letter, eyebrow labels
 * decode from symbols.
 *
 * React owns these text nodes (they change with the language), so the
 * effects never touch them: each one runs on an aria-hidden copy laid over
 * the original's place while the original is kept for screen readers, and
 * the copy is removed when it finishes. A language switch mid-effect simply
 * shows up when the copy goes.
 */

/** Scripts whose letters join or stack: split by word there, not by letter. */
const WORD_ONLY = /^(ar|fa|ur|he|hi|bn|th|ta|te|mr|gu|kn|ml|pa|my|km|si|ne|lo|am)\b/;

function borrow(el: HTMLElement): { copy: HTMLElement; done: () => void } {
  const copy = el.cloneNode(true) as HTMLElement;
  copy.removeAttribute("id");
  copy.setAttribute("aria-hidden", "true");
  copy.dataset.textCopy = "";
  el.classList.add("home-text-held");
  el.after(copy);
  let finished = false;
  return {
    copy,
    done: () => {
      if (finished) return;
      finished = true;
      copy.remove();
      el.classList.remove("home-text-held");
    },
  };
}

function headings(root: HTMLElement, cleanups: Array<() => void>, fine: boolean) {
  // On phones by word as well: thirty blurred letters at once make the scroll stutter.
  const byWord = !fine || WORD_ONLY.test(document.documentElement.lang || "");
  gsap.utils.toArray<HTMLElement>(".home-h2, .home-final-title", root).forEach((heading) => {
    ScrollTrigger.create({
      trigger: heading,
      start: "top 88%",
      once: true,
      onEnter: () => {
        const { copy, done } = borrow(heading);
        const split = SplitText.create(copy, {
          type: byWord ? "words" : "words,chars",
          charsClass: "home-char",
          wordsClass: "home-wordx",
          mask: byWord ? "words" : undefined,
        });
        const targets = byWord ? split.words : split.chars;
        const tween = gsap.from(targets, {
          yPercent: byWord ? 110 : 80,
          rotateX: byWord ? 0 : -70,
          autoAlpha: 0,
          filter: byWord ? "none" : "blur(6px)",
          transformOrigin: "50% 100%",
          duration: 0.9,
          ease: "expo.out",
          stagger: byWord ? 0.06 : { each: 0.018, from: "start" },
          onComplete: () => {
            split.revert();
            done();
          },
        });
        cleanups.push(() => {
          tween.kill();
          split.revert();
          done();
        });
      },
    });
  });
}

function eyebrows(root: HTMLElement, cleanups: Array<() => void>) {
  gsap.utils
    .toArray<HTMLElement>(".landing-label", root)
    .filter((label) => !label.closest('[data-scene="hero"]'))
    .forEach((label) => {
      ScrollTrigger.create({
        trigger: label,
        start: "top 90%",
        once: true,
        onEnter: () => {
          const text = label.textContent ?? "";
          if (!text.trim()) return;
          const height = label.offsetHeight;
          const { copy, done } = borrow(label);
          // The copy starts empty: without this the page below would jump up.
          copy.style.minHeight = `${height}px`;
          const tween = gsap.fromTo(
            copy,
            { scrambleText: { text: " ", chars: "◆◇✦+×▪", speed: 1 } },
            {
              duration: Math.min(1.4, 0.5 + text.length * 0.025),
              ease: "none",
              scrambleText: { text, chars: "◆◇✦+×▪", revealDelay: 0.2, speed: 0.6, rightToLeft: false },
              onComplete: done,
            },
          );
          cleanups.push(() => {
            tween.kill();
            done();
          });
        },
      });
    });
}

export function startText(root: HTMLElement, { fine }: { fine: boolean }): () => void {
  const cleanups: Array<() => void> = [];
  headings(root, cleanups, fine);
  eyebrows(root, cleanups);
  return () => cleanups.forEach((fn) => fn());
}
