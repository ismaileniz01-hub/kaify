import { gsap } from "gsap";

/**
 * Pointer-driven details for fine pointers with motion allowed. All
 * decorative, so they follow the pointer through quickTo springs rather than
 * jumping, and every listener is removed on cleanup.
 *
 *   [data-magnetic]  CTA wrapper leans toward the cursor (max ~10px)
 *   [data-tilt]      card tilts ≤ 6° and moves its light with the cursor
 *   [data-glow]      cursor position feeds a radial light (no transform)
 *   [data-depth]     hero stage layers shift with the cursor, by depth
 */

type Off = () => void;

function listen(el: Element, type: string, fn: (event: PointerEvent) => void): Off {
  const handler = fn as EventListener;
  el.addEventListener(type, handler, { passive: true });
  return () => el.removeEventListener(type, handler);
}

function magnetic(el: HTMLElement): Off[] {
  const xTo = gsap.quickTo(el, "x", { duration: 0.6, ease: "power3.out" });
  const yTo = gsap.quickTo(el, "y", { duration: 0.6, ease: "power3.out" });
  return [
    listen(el, "pointermove", (e) => {
      const r = el.getBoundingClientRect();
      xTo(gsap.utils.clamp(-10, 10, (e.clientX - (r.left + r.width / 2)) * 0.22));
      yTo(gsap.utils.clamp(-8, 8, (e.clientY - (r.top + r.height / 2)) * 0.3));
    }),
    listen(el, "pointerleave", () => {
      xTo(0);
      yTo(0);
    }),
  ];
}

function tilt(el: HTMLElement): Off[] {
  gsap.set(el, { transformPerspective: 900 });
  const rx = gsap.quickTo(el, "rotationX", { duration: 0.7, ease: "power3.out" });
  const ry = gsap.quickTo(el, "rotationY", { duration: 0.7, ease: "power3.out" });
  return [
    listen(el, "pointermove", (e) => {
      const r = el.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width;
      const py = (e.clientY - r.top) / r.height;
      ry((px - 0.5) * 10);
      rx((0.5 - py) * 8);
      el.style.setProperty("--mx", `${Math.round(px * 100)}%`);
      el.style.setProperty("--my", `${Math.round(py * 100)}%`);
    }),
    listen(el, "pointerleave", () => {
      rx(0);
      ry(0);
    }),
  ];
}

function glow(el: HTMLElement): Off[] {
  return [
    listen(el, "pointermove", (e) => {
      const r = el.getBoundingClientRect();
      el.style.setProperty("--mx", `${Math.round(e.clientX - r.left)}px`);
      el.style.setProperty("--my", `${Math.round(e.clientY - r.top)}px`);
    }),
  ];
}

function heroDepth(root: HTMLElement): Off[] {
  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  const layers = hero ? Array.from(hero.querySelectorAll<HTMLElement>("[data-depth]")) : [];
  if (!hero || layers.length === 0) return [];
  const movers = layers.map((layer) => ({
    depth: Number(layer.dataset.depth) || 0,
    x: gsap.quickTo(layer, "x", { duration: 1.1, ease: "power3.out" }),
    y: gsap.quickTo(layer, "y", { duration: 1.1, ease: "power3.out" }),
  }));
  let rect = hero.getBoundingClientRect();
  const measure = () => {
    rect = hero.getBoundingClientRect();
  };
  window.addEventListener("resize", measure);
  window.addEventListener("scroll", measure, { passive: true });
  return [
    listen(hero, "pointermove", (e) => {
      const nx = (e.clientX - rect.left) / rect.width - 0.5;
      const ny = (e.clientY - rect.top) / rect.height - 0.5;
      movers.forEach((m) => {
        m.x(nx * m.depth * 18);
        m.y(ny * m.depth * 14);
      });
    }),
    listen(hero, "pointerleave", () => movers.forEach((m) => (m.x(0), m.y(0)))),
    () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure);
    },
  ];
}

export function attachPointerEffects(root: HTMLElement): Off {
  const offs: Off[] = [
    ...gsap.utils.toArray<HTMLElement>("[data-magnetic]", root).flatMap(magnetic),
    ...gsap.utils.toArray<HTMLElement>("[data-tilt]", root).flatMap(tilt),
    ...gsap.utils.toArray<HTMLElement>("[data-glow]", root).flatMap(glow),
    ...heroDepth(root),
  ];
  return () => {
    offs.forEach((off) => off());
    root.querySelectorAll<HTMLElement>("[data-tilt], [data-glow]").forEach((el) => {
      el.style.removeProperty("--mx");
      el.style.removeProperty("--my");
    });
  };
}
