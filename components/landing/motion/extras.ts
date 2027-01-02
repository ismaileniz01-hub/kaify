import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { onCoachActive } from "../coach-events";
import { buzz, GEM_COLORS, type Fx } from "./fx";

/**
 * Whole-page scroll and touch details layered on top of the section scenes.
 * Everything here is decoration; each function returns its own cleanup for
 * the parts gsap.matchMedia does not revert by itself (DOM it created,
 * listeners, tickers).
 */

type Off = () => void;

/** A thin line along the top edge measures the page. */
function progressLine(root: HTMLElement): Off {
  const bar = document.createElement("div");
  bar.className = "home-progress";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = '<span class="home-progress-line"></span>';
  root.appendChild(bar);
  const trigger = ScrollTrigger.create({
    start: 0,
    end: "max",
    onUpdate: (self) => bar.style.setProperty("--p", self.progress.toFixed(4)),
  });
  bar.style.setProperty("--p", String(trigger.progress));
  return () => {
    trigger.kill();
    bar.remove();
  };
}

/** The room's light changes colour with each chapter (the coaches chapter takes the active coach's). */
function colorFlow(root: HTMLElement): Off {
  const flow = document.createElement("div");
  flow.className = "home-flow";
  flow.setAttribute("aria-hidden", "true");
  root.prepend(flow);
  const chapters: Array<[string, string]> = [
    ["[data-scene='hero']", "#8c52ff"],
    ["#about", "#3ddc97"],
    ["#coaches", "#ff5c61"],
    ["#features", "#5aa9ff"],
    ["#streak", "#ff8a3d"],
    ["#leaderboard", "#ffc861"],
    ["#faq", "#b48cff"],
    ["#pricing", "#ff8a3d"],
    ["#plans", "#ff8a3d"],
    ["#find", "#5aa9ff"],
    ["#pricing-final", "#ffc861"],
  ];
  let inCoaches = false;
  let coachColor = "#ff5c61";
  const paint = (color: string) => gsap.to(flow, { "--flow": color, duration: 1.2, ease: "power2.out", overwrite: true });
  const triggers = chapters.flatMap(([selector, color]) => {
    const section = root.querySelector<HTMLElement>(selector);
    if (!section) return [];
    return [
      ScrollTrigger.create({
        trigger: section,
        start: "top 50%",
        end: "bottom 50%",
        onToggle: (self) => {
          if (!self.isActive) return;
          inCoaches = selector === "#coaches";
          paint(inCoaches ? coachColor : color);
        },
      }),
    ];
  });
  const offCoach = onCoachActive(({ color }) => {
    coachColor = color;
    if (inCoaches) paint(color);
  });
  return () => {
    triggers.forEach((t) => t.kill());
    offCoach();
    flow.remove();
  };
}

/** Footer wordmark: letters rise in, then hop when a cursor or finger runs over them. */
function footerLetters(root: HTMLElement): Off {
  const word = root.querySelector<HTMLElement>("[data-footer-word]");
  const letters = word ? Array.from(word.querySelectorAll<HTMLElement>(".landing-footer-letter")) : [];
  if (!word || letters.length === 0) return () => {};
  gsap.from(letters, {
    yPercent: 70,
    autoAlpha: 0,
    rotate: (i) => (i % 2 ? 8 : -8),
    duration: 1.1,
    ease: "expo.out",
    stagger: 0.07,
    scrollTrigger: { trigger: word, start: "top 98%", once: true },
  });
  const busy = new WeakSet<HTMLElement>();
  const hop = (letter: HTMLElement) => {
    if (busy.has(letter)) return;
    busy.add(letter);
    gsap
      .timeline({ onComplete: () => void busy.delete(letter) })
      .to(letter, { yPercent: -28, rotate: gsap.utils.random(-10, 10), duration: 0.22, ease: "power2.out" })
      .to(letter, { yPercent: 0, rotate: 0, duration: 0.8, ease: "bounce.out" });
    buzz(5);
  };
  const onPointer = (event: PointerEvent) => {
    const letter = (event.target as Element | null)?.closest?.<HTMLElement>(".landing-footer-letter");
    if (letter) hop(letter);
  };
  const onTouch = (event: TouchEvent) => {
    const t = event.touches[0];
    if (!t) return;
    const el = document.elementFromPoint(t.clientX, t.clientY)?.closest<HTMLElement>(".landing-footer-letter");
    if (el) hop(el);
  };
  word.addEventListener("pointerover", onPointer);
  word.addEventListener("pointerdown", onPointer);
  word.addEventListener("touchmove", onTouch, { passive: true });
  return () => {
    word.removeEventListener("pointerover", onPointer);
    word.removeEventListener("pointerdown", onPointer);
    word.removeEventListener("touchmove", onTouch);
  };
}

/**
 * The hero title breathes: the accent line softens and sharpens its corners
 * (Google Sans Flex's roundness axis) on a slow loop, and the whole title gains
 * weight and roundness as you scroll away. Only with a mouse: every step sets
 * the letters anew, which costs a phone frames and battery.
 */
function breathingTitle(root: HTMLElement) {
  const title = root.querySelector<HTMLElement>("[data-hero-title]");
  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  const accent = title?.querySelector<HTMLElement>(".home-line--accent");
  if (!title || !hero || !accent) return;
  gsap.fromTo(accent, { "--rond": 0 }, { "--rond": 100, duration: 2.8, ease: "sine.inOut", yoyo: true, repeat: -1 });
  gsap.fromTo(
    title,
    { "--wght": 600 },
    {
      "--wght": 820,
      ease: "none",
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom top", scrub: 0.4 },
    },
  );
}

/** The phone explodes: the stat cards fly out of the screen to their places as the board scrolls in. */
function explodedPhone(root: HTMLElement, wide: boolean) {
  const board = root.querySelector<HTMLElement>("[data-board]");
  const phone = board?.querySelector<HTMLElement>("[data-phone]");
  const cards = board ? gsap.utils.toArray<HTMLElement>("[data-explode] > div > *", board) : [];
  if (!board || !phone || cards.length === 0) return;
  const center = () => {
    const r = phone.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  };
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: board,
      start: wide ? "top 85%" : "top 70%",
      end: wide ? "center 55%" : "bottom 75%",
      scrub: 0.7,
      invalidateOnRefresh: true,
    },
  });
  tl.fromTo(
    phone,
    { rotateY: wide ? -18 : -12, rotateX: 10, scale: 0.92 },
    { rotateY: 0, rotateX: 0, scale: 1, ease: "power2.out", duration: 1 },
    0,
  )
    .fromTo(
      phone.querySelector(".home-phone-glare"),
      { xPercent: -120 },
      { xPercent: 120, ease: "none", duration: 1 },
      0,
    )
    .fromTo(
      cards,
      {
        x: (_i, el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          return center().x - (r.left + r.width / 2) - Number(gsap.getProperty(el, "x"));
        },
        y: (_i, el: HTMLElement) => {
          const r = el.getBoundingClientRect();
          return center().y - (r.top + r.height / 2) - Number(gsap.getProperty(el, "y"));
        },
        scale: 0.4,
        rotate: (i) => [-14, 10, -8, 12][i % 4],
        autoAlpha: 0,
      },
      { x: 0, y: 0, scale: 1, rotate: 0, autoAlpha: 1, ease: "power3.out", stagger: 0.08, duration: 0.85 },
      0.1,
    );
}

/** The closing panel bursts with gems when it arrives; Kai showers more when tapped. */
function finaleGems(root: HTMLElement, fx: Fx): Off {
  const kai = root.querySelector<HTMLElement>(".home-final-kai");
  if (!kai) return () => {};
  const shower = () => {
    const r = kai.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height * 0.4, {
      count: 36,
      speed: 560,
      size: 8,
      colors: GEM_COLORS,
      shapes: ["gem", "gem", "spark"],
    });
    buzz([10, 30, 10]);
  };
  kai.dataset.toy = "true";
  kai.addEventListener("click", shower);
  return () => {
    kai.removeEventListener("click", shower);
    delete kai.dataset.toy;
  };
}

/** Pillars (phones): the swipe row's cards lean in from the side as they arrive. */
function pillarRow(root: HTMLElement, wide: boolean) {
  if (wide) return;
  const row = root.querySelector<HTMLElement>(".home-pillars");
  if (!row) return;
  gsap.from(row.children, {
    x: 80,
    rotate: 4,
    autoAlpha: 0,
    duration: 0.9,
    ease: "expo.out",
    stagger: 0.08,
    scrollTrigger: { trigger: row, start: "top 85%", once: true },
  });
}

export function buildExtras(root: HTMLElement, { wide, fine, fx }: { wide: boolean; fine: boolean; fx: Fx }): Off {
  if (fine) breathingTitle(root);
  explodedPhone(root, wide);
  pillarRow(root, wide);
  const offs: Off[] = [
    progressLine(root),
    colorFlow(root),
    footerLetters(root),
    finaleGems(root, fx),
  ];
  return () => offs.forEach((off) => off());
}
