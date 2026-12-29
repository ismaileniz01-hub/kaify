import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { buzz, type Fx } from "./fx";
import { STREAK_LEVEL_EVENT } from "./companion";

/**
 * Scroll choreography for the homepage. Every function runs inside a
 * gsap.matchMedia context, so its tweens and ScrollTriggers are reverted
 * automatically when the media query stops matching or the page unmounts.
 *
 * Easing family: "expo.out" (≈ cubic-bezier(0.16,1,0.3,1)) for entrances,
 * "none" for anything scrubbed to the scrollbar.
 */

const ENTER = "expo.out";

/** Headings and closing panels rise once as they arrive. */
function reveals(root: HTMLElement) {
  // What the reader already sees when this file arrives stays as it is, a card
  // that only peeks in included: on a phone that is the first plan's price.
  const items = gsap.utils
    .toArray<HTMLElement>("[data-reveal]", root)
    .filter((item) => item.getBoundingClientRect().top > window.innerHeight);
  gsap.set(items, { autoAlpha: 0, y: 48 });
  ScrollTrigger.batch(items, {
    // Thumbs scroll fast; a late start leaves them looking at an empty screen.
    start: window.innerWidth < 768 ? "top 96%" : "top 86%",
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { autoAlpha: 1, y: 0, duration: 1.1, ease: ENTER, stagger: 0.12, overwrite: true }),
  });
}

/** The brand statement lights up word by word, tied to the scrollbar. */
function statement(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-words]").forEach((block) => {
    const words = block.querySelectorAll(".home-word");
    if (words.length === 0) return;
    gsap.fromTo(
      words,
      { opacity: 0.16 },
      {
        opacity: 1,
        ease: "none",
        stagger: 0.08,
        scrollTrigger: { trigger: block, start: "top 82%", end: "bottom 48%", scrub: 0.6 },
      },
    );
  });
}

/** Pillar rules draw in left to right; contents follow a beat behind. */
function pillars(root: HTMLElement) {
  const list = root.querySelector<HTMLElement>(".home-pillars");
  if (!list) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: list, start: "top 80%", once: true } });
  tl.from(list.querySelectorAll(".home-pillar-icon, .home-pillar-title, .home-pillar-desc"), {
    autoAlpha: 0,
    y: 18,
    duration: 0.9,
    ease: ENTER,
    stagger: { each: 0.035, from: "start" },
  });
}

/** The receipt's prices are struck through one by one, then the answer arrives. */
function value(root: HTMLElement) {
  const scene = root.querySelector<HTMLElement>('[data-scene="value"]');
  if (!scene) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: scene, start: "top 72%", once: true } });
  tl.from(scene.querySelectorAll(".home-receipt-row"), {
    autoAlpha: 0,
    x: -16,
    duration: 0.7,
    ease: ENTER,
    stagger: 0.08,
  })
    .fromTo(
      scene.querySelectorAll(".home-receipt-price"),
      { "--strike": 0 },
      { "--strike": 1, duration: 0.45, ease: "power2.inOut", stagger: 0.14 },
      0.35,
    )
    .from(
      scene.querySelector(".home-value-card"),
      { autoAlpha: 0, y: 60, scale: 0.96, duration: 1.2, ease: ENTER },
      0.55,
    );
}

/** Hero copy and stage drift apart as the page scrolls away (wide screens). */
function heroExit(root: HTMLElement) {
  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  if (!hero) return;
  const scrub = { trigger: hero, start: "top top", end: "bottom top", scrub: true };
  const copy = hero.querySelector("[data-hero-copy]");
  const stage = hero.querySelector("[data-hero-stage]");
  if (copy) gsap.to(copy, { y: -90, autoAlpha: 0.15, ease: "none", scrollTrigger: scrub });
  if (stage) gsap.to(stage, { y: 70, scale: 0.94, ease: "none", scrollTrigger: { ...scrub } });
}

/** The analytics board straightens out of perspective; its columns travel at different depths. */
function board(root: HTMLElement, wide: boolean) {
  const boardEl = root.querySelector<HTMLElement>("[data-board]");
  if (!boardEl) return;
  gsap.fromTo(
    boardEl,
    { rotateX: wide ? 16 : 8, y: 60, scale: 0.94, transformOrigin: "50% 100%" },
    {
      rotateX: 0,
      y: 0,
      scale: 1,
      ease: "none",
      scrollTrigger: { trigger: boardEl, start: "top bottom", end: "top 30%", scrub: 0.8 },
    },
  );
  if (!wide) return;
  boardEl.querySelectorAll<HTMLElement>("[data-layer]").forEach((layer) => {
    const depth = Number(layer.dataset.layer) || 0;
    gsap.fromTo(
      layer,
      { y: depth * -40 },
      {
        y: depth * 40,
        ease: "none",
        scrollTrigger: { trigger: boardEl, start: "top bottom", end: "bottom top", scrub: true },
      },
    );
  });
}

/** Kai rises a little against the closing panel. */
function finale(root: HTMLElement) {
  const kai = root.querySelector<HTMLElement>("[data-depth-scroll]");
  if (!kai) return;
  gsap.fromTo(
    kai,
    { y: 80 },
    { y: -30, ease: "none", scrollTrigger: { trigger: kai, start: "top bottom", end: "bottom top", scrub: true } },
  );
}

/**
 * Pricing: each plan ticks its perks in as it arrives, the comparison rows
 * slide in one after another and the recommended column lights up last.
 */
function plans(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>(".pp-plan").forEach((card) => {
    const perks = card.querySelectorAll(".pp-perks li");
    if (perks.length === 0) return;
    gsap.from(perks, {
      x: -14,
      autoAlpha: 0,
      duration: 0.6,
      ease: ENTER,
      stagger: 0.06,
      scrollTrigger: { trigger: card, start: "top 78%", once: true },
    });
  });
  const rows = gsap.utils.toArray<HTMLElement>("[data-row]", root);
  if (rows.length > 0) {
    gsap.from(rows, {
      y: 18,
      autoAlpha: 0,
      duration: 0.7,
      ease: ENTER,
      stagger: 0.05,
      scrollTrigger: { trigger: rows[0], start: "top 85%", once: true },
    });
  }
}

export function buildScenes(root: HTMLElement, { wide }: { wide: boolean }) {
  reveals(root);
  statement(root);
  pillars(root);
  value(root);
  if (wide) heroExit(root);
  board(root, wide);
  finale(root);
  plans(root);
}

/**
 * Streak: the section holds (CSS sticky — Lenis keeps native scroll, so it
 * pins in the same frame) while the day counter climbs to the goal. On wide
 * screens each of Kai's forms lights up as its day is reached; on phones the
 * single Kai on the stage grows into the next form. Every level-up throws
 * sparks (and a haptic tick on Android) and tells the companion.
 */
export function pinStreak(root: HTMLElement, fx: Fx): () => void {
  const section = root.querySelector<HTMLElement>('[data-scene="streak"]');
  const track = section?.querySelector<HTMLElement>(".home-streak-track");
  const counter = section?.querySelector<HTMLElement>("[data-streak-count]");
  const stage = section?.querySelector<HTMLElement>("[data-evo-stage]");
  const steps = section ? Array.from(section.querySelectorAll<HTMLElement>(".home-evo-step")) : [];
  if (!section || !track || !counter || steps.length === 0) return () => {};

  const unlockDays = steps.map((step) => Number(step.dataset.day) || 1);
  const goal = Math.max(...unlockDays, 1);
  const original = counter.textContent ?? "";
  const originalLevel = stage?.dataset.level;
  let lastDay = -1;
  let lastLevel = 0;

  const celebrate = (level: number) => {
    const stageVisible = stage && stage.offsetParent !== null;
    const source = stageVisible ? stage : steps[level - 1]?.querySelector<HTMLElement>(".home-evo-figure");
    if (!source) return;
    const r = source.getBoundingClientRect();
    fx.burst(r.left + r.width / 2, r.top + r.height * 0.55, {
      count: 22 + level * 8,
      speed: 380 + level * 60,
      colors: ["#ff8a3d", "#ffc861", "#ff5c61", "#ffffff", "#b48cff"],
      shapes: ["spark", "spark", "dot", "gem"],
      gravity: 600,
    });
    buzz(level === steps.length ? [16, 40, 16, 40, 30] : [12, 30, 12]);
    gsap.fromTo(counter, { scale: 1.25 }, { scale: 1, duration: 0.6, ease: "elastic.out(1, 0.4)" });
  };

  const render = (progress: number) => {
    const day = Math.max(1, Math.round(1 + progress * (goal - 1)));
    if (day === lastDay) return;
    lastDay = day;
    counter.textContent = String(day);
    let level = 0;
    steps.forEach((step, i) => {
      const on = day >= (unlockDays[i] || 1);
      if (on) level = i + 1;
      const lit = String(on);
      if (step.dataset.lit !== lit) step.dataset.lit = lit;
    });
    if (level !== lastLevel) {
      const rising = level > lastLevel && lastLevel > 0;
      lastLevel = level;
      if (stage) stage.dataset.level = String(level);
      window.dispatchEvent(new CustomEvent(STREAK_LEVEL_EVENT, { detail: level }));
      if (rising) celebrate(level);
    }
  };

  section.dataset.pinned = "true";
  render(0);
  const trigger = ScrollTrigger.create({
    trigger: track,
    start: "top top",
    end: "bottom bottom",
    onUpdate: (self) => render(Math.min(1, self.progress / 0.85)),
  });

  return () => {
    trigger.kill();
    delete section.dataset.pinned;
    steps.forEach((step) => delete step.dataset.lit);
    if (stage && originalLevel) stage.dataset.level = originalLevel;
    counter.textContent = original;
  };
}
