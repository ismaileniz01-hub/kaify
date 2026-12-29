import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { CustomBounce } from "gsap/CustomBounce";
import { onCoachActive } from "../coach-events";
import { buzz, GEM_COLORS, type Fx } from "./fx";

/**
 * Kai keeps you company down the page. As the hero scrolls away he flies out
 * of it into a corner dock; from there he reacts to each section (the active
 * coach's colour, a flame in the streak, a trophy at the leaderboard), grows
 * with the streak counter, bounces when tapped, and at the closing panel he
 * flies along a curve into the big Kai and disappears into him.
 *
 * Structure: outer (scroll fly-in) > body (flight to the finale) > face
 * (bounce, growth) > img (look direction, spin). Each layer has one owner, so the tweens
 * never fight over the same transform.
 */

const AVATAR = (level: number) => `/avatars/kai-level-${level}.webp`;
export const STREAK_LEVEL_EVENT = "kaify:streak-level";

type Mood = { color: string; badge: string; level?: number };

const MOODS: Record<string, Mood> = {
  about: { color: "#b48cff", badge: "", level: 2 },
  coaches: { color: "#b48cff", badge: "💬", level: 2 },
  features: { color: "#7cc4ff", badge: "📈", level: 2 },
  streak: { color: "#ff8a3d", badge: "🔥" },
  leaderboard: { color: "#ffc861", badge: "🏆", level: 4 },
  faq: { color: "#b48cff", badge: "💡", level: 4 },
};

export function startCompanion(root: HTMLElement, fx: Fx, { fine }: { fine: boolean }): () => void {
  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  const heroKai = hero?.querySelector<HTMLElement>("[data-hero-kai]");
  const heroKaiLayer = hero?.querySelector<HTMLElement>(".home-stage-kai");
  if (!hero || !heroKai || !heroKaiLayer) return () => {};

  const outer = document.createElement("div");
  outer.className = "home-companion";
  outer.setAttribute("aria-hidden", "true");
  outer.innerHTML = `<div class="home-companion-body"><span class="home-companion-glow"></span><span class="home-companion-face"><img class="home-companion-img" src="${AVATAR(2)}" alt="" width="96" height="98" decoding="async" draggable="false"></span><span class="home-companion-badge"></span></div>`;
  root.appendChild(outer);
  const body = outer.querySelector<HTMLElement>(".home-companion-body")!;
  const face = outer.querySelector<HTMLElement>(".home-companion-face")!;
  const img = outer.querySelector<HTMLImageElement>(".home-companion-img")!;
  const badge = outer.querySelector<HTMLElement>(".home-companion-badge")!;
  const triggers: ScrollTrigger[] = [];
  const offs: Array<() => void> = [];

  CustomBounce.create("kaiBounce", { strength: 0.55, squash: 2.2, squashID: "kaiBounce-squash" });

  // ---- Fly-in: from the hero's Kai to the dock, tied to the scrollbar ----
  const dockCenter = () => {
    const r = outer.getBoundingClientRect();
    return {
      x: r.left + r.width / 2 - Number(gsap.getProperty(outer, "x")),
      y: r.top + r.height / 2 - Number(gsap.getProperty(outer, "y")),
      w: r.width / (Number(gsap.getProperty(outer, "scale")) || 1),
    };
  };
  const heroStart = () => {
    const r = heroKai.getBoundingClientRect();
    const docTop = r.top + window.scrollY;
    const start = hero.offsetTop;
    return { x: r.left + r.width / 2, y: docTop - start + r.height / 2, w: r.width };
  };
  const flyIn = gsap.timeline({
    scrollTrigger: {
      trigger: hero,
      start: "top top",
      end: "bottom 15%",
      scrub: 0.5,
      invalidateOnRefresh: true,
    },
  });
  flyIn
    .fromTo(
      outer,
      {
        x: () => heroStart().x - dockCenter().x,
        y: () => heroStart().y - dockCenter().y,
        scale: () => gsap.utils.clamp(1, 5, heroStart().w / dockCenter().w),
        autoAlpha: 0,
      },
      { x: 0, y: 0, scale: 1, autoAlpha: 1, ease: "power2.inOut", duration: 1 },
    )
    .to(heroKaiLayer, { autoAlpha: 0, duration: 0.25, ease: "none" }, 0);
  if (flyIn.scrollTrigger) triggers.push(flyIn.scrollTrigger);

  // ---- Moods ----
  let level = 2;
  let streakLevel = 1;
  let coachColor = MOODS.coaches.color;
  let mood = "";

  const setLevel = (next: number, celebrate: boolean) => {
    if (next === level) return;
    level = next;
    gsap
      .timeline()
      .to(face, { scale: 0.6, duration: 0.12, ease: "power2.in" })
      .add(() => {
        img.src = AVATAR(next);
      })
      .to(face, { scale: 1, duration: 0.7, ease: "elastic.out(1, 0.45)" });
    if (celebrate) {
      const r = outer.getBoundingClientRect();
      fx.burst(r.left + r.width / 2, r.top + r.height / 2, { count: 24, speed: 380, colors: ["#ff8a3d", "#ffc861", "#ffffff", "#b48cff"] });
    }
  };

  const setMood = (id: string) => {
    if (id === mood) return;
    mood = id;
    const m = MOODS[id];
    if (!m) return;
    outer.dataset.mood = id;
    outer.style.setProperty("--mood", id === "coaches" ? coachColor : m.color);
    badge.textContent = m.badge;
    gsap.fromTo(badge, { scale: 0, rotate: -30 }, { scale: 1, rotate: 0, duration: 0.6, ease: "back.out(2.4)" });
    setLevel(m.level ?? streakLevel, false);
  };

  Object.keys(MOODS).forEach((id) => {
    const section = root.querySelector<HTMLElement>(`#${id}`);
    if (!section) return;
    triggers.push(
      ScrollTrigger.create({
        trigger: section,
        start: "top 55%",
        end: "bottom 55%",
        onToggle: (self) => {
          if (self.isActive) setMood(id);
        },
      }),
    );
  });

  offs.push(
    onCoachActive(({ color }) => {
      coachColor = color;
      if (mood === "coaches") outer.style.setProperty("--mood", color);
    }),
  );

  const onStreakLevel = (event: Event) => {
    const next = (event as CustomEvent<number>).detail;
    if (typeof next !== "number") return;
    streakLevel = next;
    if (mood === "streak") setLevel(next, next > level);
  };
  window.addEventListener(STREAK_LEVEL_EVENT, onStreakLevel);
  offs.push(() => window.removeEventListener(STREAK_LEVEL_EVENT, onStreakLevel));

  // ---- Finale: Kai flies along a curve into the big Kai and merges ----
  const final = root.querySelector<HTMLElement>("#pricing");
  const finalKai = final?.querySelector<HTMLElement>(".home-final-kai");
  if (final && finalKai) {
    let flight: gsap.core.Timeline | undefined;
    triggers.push(
      ScrollTrigger.create({
        trigger: final,
        start: "top 62%",
        onEnter: () => {
          const from = body.getBoundingClientRect();
          const to = finalKai.getBoundingClientRect();
          const dx = to.left + to.width / 2 - (from.left + from.width / 2);
          const dy = to.top + to.height * 0.45 - (from.top + from.height / 2);
          flight?.kill();
          flight = gsap
            .timeline()
            .to(body, {
              motionPath: {
                path: [
                  { x: 0, y: 0 },
                  { x: dx * 0.35, y: Math.min(dy, 0) - 140 },
                  { x: dx, y: dy },
                ],
                curviness: 1.3,
              },
              scale: gsap.utils.clamp(1, 3.5, (to.width * 0.5) / from.width),
              rotate: 360,
              duration: 1.1,
              ease: "power2.inOut",
            })
            .to(body, { autoAlpha: 0, duration: 0.2 }, ">-0.15")
            .add(() => {
              const r = finalKai.getBoundingClientRect();
              fx.burst(r.left + r.width / 2, r.top + r.height * 0.45, { count: 60, speed: 620, size: 9, colors: GEM_COLORS });
              buzz([14, 40, 14]);
              gsap.fromTo(finalKai, { scale: 1.06 }, { scale: 1, duration: 0.9, ease: "elastic.out(1, 0.4)" });
            });
        },
        onLeaveBack: () => {
          flight?.kill();
          flight = gsap.timeline().to(body, { x: 0, y: 0, scale: 1, rotate: 0, autoAlpha: 1, duration: 0.7, ease: "expo.out" });
        },
      }),
    );
    offs.push(() => flight?.kill());
  }

  // ---- Tap: bounce, burst, buzz; every fifth tap he spins ----
  let taps = 0;
  const onTap = () => {
    taps += 1;
    const r = outer.getBoundingClientRect();
    const spin = taps % 5 === 0;
    gsap
      .timeline()
      .to(face, { y: -48, duration: 0.3, ease: "power2.out" })
      .to(face, { y: 0, duration: 0.9, ease: "kaiBounce" })
      .to(face, { scaleX: 1.35, scaleY: 0.72, duration: 0.9, ease: "kaiBounce-squash", transformOrigin: "50% 100%" }, "<");
    if (spin) gsap.fromTo(img, { rotate: 0 }, { rotate: 360, duration: 0.9, ease: "power3.out" });
    fx.burst(r.left + r.width / 2, r.top + r.height / 3, {
      count: spin ? 48 : 18,
      speed: spin ? 560 : 360,
      colors: [getComputedStyle(outer).getPropertyValue("--mood").trim() || "#b48cff", "#ffffff", "#ffc861"],
    });
    buzz(spin ? [12, 30, 12, 30, 20] : 10);
  };
  outer.addEventListener("click", onTap);
  offs.push(() => outer.removeEventListener("click", onTap));

  // ---- Fine pointers: Kai turns to look at the cursor ----
  if (fine) {
    let facing = 1;
    const onMove = (event: PointerEvent) => {
      const r = outer.getBoundingClientRect();
      const next = event.clientX < r.left + r.width / 2 ? -1 : 1;
      if (next === facing) return;
      facing = next;
      gsap.to(img, { scaleX: next, duration: 0.35, ease: "power3.out", overwrite: "auto" });
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    offs.push(() => window.removeEventListener("pointermove", onMove));
  }

  return () => {
    triggers.forEach((t) => t.kill());
    offs.forEach((off) => off());
    flyIn.kill();
    gsap.set(heroKaiLayer, { clearProps: "opacity,visibility" });
    outer.remove();
  };
}
