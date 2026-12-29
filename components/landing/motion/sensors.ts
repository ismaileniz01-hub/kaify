import { gsap } from "gsap";

/**
 * The phone's tilt, smoothed to -1…1 on both axes. The hero sky (shader), the
 * hero stage layers, [data-tilt] cards and [data-gyro] figures lean with it.
 * iOS asks for permission, so a "Tilt to play" button appears in the hero only
 * there. Used where there is no mouse.
 */

export const tilt = { x: 0, y: 0 };

type OrientationCtor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

type Off = () => void;

export function startGyro(root: HTMLElement): Off {
  const target = { x: 0, y: 0 };
  let baseBeta: number | null = null;
  let listening = false;

  const onOrientation = (event: DeviceOrientationEvent) => {
    if (event.beta == null || event.gamma == null) return;
    // The first reading is "neutral": people hold phones at very different angles.
    if (baseBeta === null) baseBeta = event.beta;
    // Let the neutral point drift slowly toward how the phone is being held.
    baseBeta += (event.beta - baseBeta) * 0.004;
    target.x = gsap.utils.clamp(-1, 1, event.gamma / 28);
    target.y = gsap.utils.clamp(-1, 1, (event.beta - baseBeta) / 24);
  };

  const listen = () => {
    if (listening) return;
    listening = true;
    window.addEventListener("deviceorientation", onOrientation);
    root.dataset.gyro = "on";
  };

  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  const layers = hero ? Array.from(hero.querySelectorAll<HTMLElement>("[data-depth]")) : [];
  const movers = layers.map((layer) => ({
    depth: Number(layer.dataset.depth) || 0,
    x: gsap.quickTo(layer, "x", { duration: 0.9, ease: "power3.out" }),
    y: gsap.quickTo(layer, "y", { duration: 0.9, ease: "power3.out" }),
  }));
  const cards = gsap.utils.toArray<HTMLElement>("[data-tilt]", root).map((el) => {
    gsap.set(el, { transformPerspective: 900 });
    return {
      rx: gsap.quickTo(el, "rotationX", { duration: 0.8, ease: "power3.out" }),
      ry: gsap.quickTo(el, "rotationY", { duration: 0.8, ease: "power3.out" }),
    };
  });
  const figures = gsap.utils.toArray<HTMLElement>("[data-gyro]", root).map((el) => ({
    depth: Number(el.dataset.gyro) || 1,
    x: gsap.quickTo(el, "x", { duration: 1, ease: "power3.out" }),
  }));

  let lastX = 0;
  let lastY = 0;
  const tick = () => {
    tilt.x += (target.x - tilt.x) * 0.12;
    tilt.y += (target.y - tilt.y) * 0.12;
    if (Math.abs(tilt.x - lastX) + Math.abs(tilt.y - lastY) < 0.002) return;
    lastX = tilt.x;
    lastY = tilt.y;
    movers.forEach((m) => {
      m.x(tilt.x * m.depth * 16);
      m.y(tilt.y * m.depth * 12);
    });
    cards.forEach((c) => {
      c.rx(tilt.y * -7);
      c.ry(tilt.x * 9);
    });
    figures.forEach((f) => f.x(tilt.x * f.depth * 14));
  };
  gsap.ticker.add(tick);

  const Ctor = (typeof DeviceOrientationEvent !== "undefined" ? DeviceOrientationEvent : undefined) as
    | OrientationCtor
    | undefined;
  const toggle = root.querySelector<HTMLButtonElement>("[data-motion-toggle]");
  let onToggle: (() => void) | undefined;

  if (Ctor && typeof Ctor.requestPermission === "function") {
    // iOS: permission must come from a tap, so offer the button.
    if (toggle) {
      toggle.hidden = false;
      onToggle = () => {
        void Ctor.requestPermission?.()
          .then((state) => {
            if (state === "granted") listen();
          })
          .catch(() => {})
          .finally(() => {
            toggle.hidden = true;
          });
      };
      toggle.addEventListener("click", onToggle);
    }
  } else if (Ctor) {
    listen();
  }

  return () => {
    gsap.ticker.remove(tick);
    window.removeEventListener("deviceorientation", onOrientation);
    if (toggle && onToggle) toggle.removeEventListener("click", onToggle);
    if (toggle) toggle.hidden = true;
    delete root.dataset.gyro;
    tilt.x = 0;
    tilt.y = 0;
  };
}
