import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

/** Smooth wheel scrolling, driven by GSAP's ticker so both share one frame. */
export function startLenis(): () => void {
  const lenis = new Lenis({ autoRaf: false, autoToggle: true, stopInertiaOnNavigate: true });
  lenis.on("scroll", ScrollTrigger.update);
  const tick = (time: number) => lenis.raf(time * 1000);
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  // In-page anchors glide too (the mobile menu keeps its own click handling).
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
  document.addEventListener("click", onClick, true);

  return () => {
    document.removeEventListener("click", onClick, true);
    gsap.ticker.remove(tick);
    lenis.destroy();
  };
}
