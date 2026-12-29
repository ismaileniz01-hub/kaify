import { gsap } from "gsap";

/**
 * Fine pointers: a soft halo trails the cursor (the system cursor stays; the
 * halo is decoration). It swells over anything clickable, opens into a wide
 * lens over tilt cards and pinches when pressed.
 */
export function startCursor(root: HTMLElement): () => void {
  const halo = document.createElement("div");
  halo.className = "home-cursor";
  halo.setAttribute("aria-hidden", "true");
  const dot = document.createElement("div");
  dot.className = "home-cursor-dot";
  dot.setAttribute("aria-hidden", "true");
  root.append(halo, dot);

  gsap.set([halo, dot], { xPercent: -50, yPercent: -50, autoAlpha: 0 });
  const hx = gsap.quickTo(halo, "x", { duration: 0.5, ease: "power3.out" });
  const hy = gsap.quickTo(halo, "y", { duration: 0.5, ease: "power3.out" });
  const dx = gsap.quickTo(dot, "x", { duration: 0.12, ease: "power3.out" });
  const dy = gsap.quickTo(dot, "y", { duration: 0.12, ease: "power3.out" });
  let shown = false;
  let state = "";

  const setState = (next: string) => {
    if (next === state) return;
    state = next;
    halo.dataset.state = next;
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerType !== "mouse") return;
    if (!shown) {
      shown = true;
      gsap.set([halo, dot], { x: event.clientX, y: event.clientY });
      gsap.to([halo, dot], { autoAlpha: 1, duration: 0.3 });
    }
    hx(event.clientX);
    hy(event.clientY);
    dx(event.clientX);
    dy(event.clientY);
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("a, button, [role='button'], .home-companion")) setState("link");
    else if (target?.closest("[data-tilt], .home-board-orbit")) setState("lens");
    else if (target?.closest("p, h1, h2, h3, li")) setState("text");
    else setState("");
  };
  const onLeave = () => {
    shown = false;
    gsap.to([halo, dot], { autoAlpha: 0, duration: 0.3 });
  };
  const onDown = () => gsap.to(halo, { scale: 0.75, duration: 0.15, ease: "power2.out" });
  const onUp = () => gsap.to(halo, { scale: 1, duration: 0.5, ease: "elastic.out(1, 0.4)" });

  window.addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerdown", onDown, { passive: true });
  window.addEventListener("pointerup", onUp, { passive: true });

  return () => {
    window.removeEventListener("pointermove", onMove);
    document.documentElement.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("pointerdown", onDown);
    window.removeEventListener("pointerup", onUp);
    halo.remove();
    dot.remove();
  };
}
