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

/** The name band drifts; scroll speed spins it up, scroll direction steers it, and it leans. */
function marquee(root: HTMLElement): Off {
  const band = root.querySelector<HTMLElement>("[data-marquee]");
  const track = band?.querySelector<HTMLElement>("[data-marquee-track]");
  if (!band || !track) return () => {};
  band.dataset.driven = "true";
  const loop = gsap.to(track, { xPercent: -50, duration: 38, ease: "none", repeat: -1 });
  const skew = gsap.quickTo(track, "skewX", { duration: 0.4, ease: "power3.out" });
  let direction = 1;
  const trigger = ScrollTrigger.create({
    start: 0,
    end: "max",
    onUpdate: (self) => {
      const velocity = self.getVelocity();
      direction = self.direction;
      const boost = 1 + Math.min(Math.abs(velocity) / 220, 9);
      gsap.to(loop, { timeScale: direction * boost, duration: 0.15, overwrite: true });
      gsap.to(loop, { timeScale: direction, duration: 1.4, delay: 0.15, ease: "power2.out", overwrite: false });
      skew(gsap.utils.clamp(-14, 14, velocity / -180));
    },
  });
  const settle = gsap.delayedCall(0.2, () => skew(0));
  const onScrollEnd = () => settle.restart(true);
  window.addEventListener("scrollend", onScrollEnd);
  return () => {
    trigger.kill();
    loop.kill();
    settle.kill();
    window.removeEventListener("scrollend", onScrollEnd);
    delete band.dataset.driven;
    gsap.set(track, { clearProps: "transform" });
  };
}

/** A thin line of fire along the top edge measures the page; a flame rides its tip. */
function progressFlame(root: HTMLElement): Off {
  const bar = document.createElement("div");
  bar.className = "home-progress";
  bar.setAttribute("aria-hidden", "true");
  bar.innerHTML = '<span class="home-progress-line"></span><span class="home-progress-flame"></span>';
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
    ["#compare", "#5aa9ff"],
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

/** Leaderboard flags orbit the card in 3D; scrolling (and dragging, with a mouse) spins the orbit. */
function flagOrbit(root: HTMLElement, fine: boolean): Off {
  const orbit = root.querySelector<HTMLElement>(".home-board-orbit");
  const flags = orbit ? Array.from(orbit.querySelectorAll<HTMLElement>(".home-orbit-flag")) : [];
  if (!orbit || flags.length === 0) return () => {};
  orbit.dataset.orbit = "on";
  let angle = 0;
  let spin = 0.25; // radians per second
  let visible = false;
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  io.observe(orbit);

  const place = (dt: number) => {
    if (!visible) return;
    spin += (0.25 * Math.sign(spin || 1) - spin) * Math.min(1, dt * 1.2);
    angle += spin * dt;
    const w = orbit.clientWidth;
    const h = orbit.clientHeight;
    flags.forEach((flag, i) => {
      const a = angle + (i / flags.length) * Math.PI * 2;
      const depth = Math.sin(a);
      const x = Math.cos(a) * w * 0.56;
      const y = depth * h * 0.18 + Math.sin(a * 2 + i) * h * 0.06;
      const s = 0.7 + (depth + 1) * 0.25;
      flag.style.transform = `translate3d(${x}px, ${y}px, 0) scale(${s.toFixed(3)})`;
      flag.style.zIndex = depth > 0 ? "2" : "0";
      flag.style.opacity = (0.45 + (depth + 1) * 0.275).toFixed(3);
    });
  };
  const tick = (_time: number, deltaMs: number) => place(Math.min(0.05, deltaMs / 1000));
  gsap.ticker.add(tick);

  const trigger = ScrollTrigger.create({
    trigger: orbit,
    start: "top bottom",
    end: "bottom top",
    onUpdate: (self) => {
      spin += gsap.utils.clamp(-3, 3, self.getVelocity() / 900);
    },
  });

  let dragX: number | null = null;
  const onDown = (event: PointerEvent) => {
    if (event.pointerType === "mouse") dragX = event.clientX;
  };
  const onMove = (event: PointerEvent) => {
    if (dragX === null) return;
    spin = gsap.utils.clamp(-8, 8, (event.clientX - dragX) * 0.08);
    dragX = event.clientX;
  };
  const onUp = () => {
    dragX = null;
  };
  if (fine) {
    orbit.addEventListener("pointerdown", onDown);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerup", onUp);
  }

  return () => {
    gsap.ticker.remove(tick);
    io.disconnect();
    trigger.kill();
    orbit.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointermove", onMove);
    window.removeEventListener("pointerup", onUp);
    delete orbit.dataset.orbit;
    flags.forEach((flag) => {
      flag.style.removeProperty("transform");
      flag.style.removeProperty("z-index");
      flag.style.removeProperty("opacity");
    });
  };
}

/**
 * The hero title breathes: the accent line softens and sharpens its corners
 * (Google Sans Flex's roundness axis) on a slow loop, and the whole title gains
 * weight and roundness as you scroll away.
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
  breathingTitle(root);
  explodedPhone(root, wide);
  pillarRow(root, wide);
  const offs: Off[] = [
    marquee(root),
    progressFlame(root),
    colorFlow(root),
    footerLetters(root),
    flagOrbit(root, fine),
    finaleGems(root, fx),
  ];
  return () => offs.forEach((off) => off());
}
