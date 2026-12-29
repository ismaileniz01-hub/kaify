import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { CustomEase } from "gsap/CustomEase";
import { CustomBounce } from "gsap/CustomBounce";
import Lenis from "lenis";
import { attachPointerEffects } from "./pointer";
import { buildScenes, pinStreak } from "./scenes";
import { buildExtras } from "./extras";
import { createFx } from "./fx";
import { startShader } from "./shader";
import { startSensors } from "./sensors";
import { startCompanion } from "./companion";
import { startText } from "./text";
import { startCursor } from "./cursor";

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin, CustomEase, CustomBounce);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";
const WIDE = "(min-width: 1024px)";
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

/** Smooth wheel scrolling, driven by GSAP's ticker so both share one frame. */
function startLenis(): () => void {
  const lenis = new Lenis({ autoRaf: false, autoToggle: true, stopInertiaOnNavigate: true });
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  // In-page anchors glide too (fine pointers only; touch keeps native jumps
  // and the mobile menu keeps its own click handling).
  const onClick = (event: MouseEvent) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest?.("a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.closest("#landing-mobile-menu")) return;
    const url = new URL(link.href, window.location.href);
    if (url.pathname !== window.location.pathname || !url.hash) return;
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!target) return;
    event.preventDefault();
    event.stopPropagation();
    lenis.scrollTo(target, { offset: -72, duration: 1.2 });
    history.pushState(null, "", url.hash);
  };
  const anchorsEnabled = window.matchMedia(FINE_POINTER).matches;
  if (anchorsEnabled) document.addEventListener("click", onClick, true);

  return () => {
    if (anchorsEnabled) document.removeEventListener("click", onClick, true);
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
}

export function mountLandingMotion(root: HTMLElement): () => void {
  const stopLenis = startLenis();
  const mm = gsap.matchMedia(root);

  mm.add(
    { motion: MOTION_OK, wide: WIDE, fine: `${FINE_POINTER} and ${MOTION_OK}` },
    (context) => {
      const { motion, wide, fine } = context.conditions as Record<"motion" | "wide" | "fine", boolean>;
      const undo: Array<() => void> = [];
      if (motion) {
        root.dataset.motion = "on";
        const fx = createFx(root);
        undo.push(() => fx.destroy(), () => delete root.dataset.motion);
        // Pinning changes the page height, so it goes first and everything
        // below measures against the final layout.
        undo.push(pinStreak(root, fx));
        buildScenes(root, { wide });
        undo.push(buildExtras(root, { wide, fine, fx }));
        undo.push(startShader(root));
        undo.push(startCompanion(root, fx, { fine }));
        undo.push(startText(root));
        undo.push(startSensors(root, fx, { fine }));
        if (fine) undo.push(startCursor(root));
      }
      if (fine) undo.push(attachPointerEffects(root));
      ScrollTrigger.refresh();
      // Cleanups run newest first, so DOM made late is gone before what it relied on.
      return () => undo.reverse().forEach((fn) => fn());
    },
  );

  // Fonts and lazy images move things after first measure.
  const refresh = () => ScrollTrigger.refresh();
  void document.fonts?.ready.then(refresh);
  window.addEventListener("load", refresh, { once: true });

  return () => {
    window.removeEventListener("load", refresh);
    mm.revert();
    stopLenis();
  };
}
