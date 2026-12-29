import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { MotionPathPlugin } from "gsap/MotionPathPlugin";
import { CustomEase } from "gsap/CustomEase";
import { CustomBounce } from "gsap/CustomBounce";
import { attachPointerEffects } from "./pointer";
import { buildScenes, pinStreak } from "./scenes";
import { buildExtras } from "./extras";
import { createFx } from "./fx";
import { startShader } from "./shader";
import { startGyro } from "./sensors";
import { startCompanion } from "./companion";
import { startText } from "./text";

gsap.registerPlugin(ScrollTrigger, MotionPathPlugin, CustomEase, CustomBounce);

const MOTION_OK = "(prefers-reduced-motion: no-preference)";
const WIDE = "(min-width: 1024px)";
const FINE_POINTER = "(hover: hover) and (pointer: fine)";

/** A wheel needs smoothing; a finger scrolls by itself, so phones do not load this. */
function smoothWheel(): () => void {
  if (!window.matchMedia(FINE_POINTER).matches) return () => {};
  let stop: (() => void) | undefined;
  let gone = false;
  void import("./smooth-wheel").then(({ startLenis }) => {
    if (!gone) stop = startLenis();
  });
  return () => {
    gone = true;
    stop?.();
  };
}

export function mountLandingMotion(root: HTMLElement): () => void {
  const stopLenis = smoothWheel();
  // Phones show and hide their address bar while scrolling; that is no new layout.
  ScrollTrigger.config({ ignoreMobileResize: true });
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
        undo.push(startText(root, { fine }));
        if (!fine) undo.push(startGyro(root));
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
