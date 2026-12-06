import { gsap } from "gsap";
import { buzz, type Fx } from "./fx";

/**
 * Phone-first senses: tilt (gyroscope), taps and the finger's path.
 *
 *   tilt      The phone's tilt, smoothed to -1…1 on both axes. The hero sky
 *             (shader), the hero stage layers, [data-tilt] cards and
 *             [data-gyro] figures lean with it. iOS asks for permission, so
 *             a "Tilt to play" button appears in the hero only there.
 *   taps      Every tap throws a small burst of gems from the finger, with a
 *             haptic tick on Android.
 *   trail     The finger leaves a short ribbon of light while it moves.
 */

export const tilt = { x: 0, y: 0 };

type OrientationCtor = typeof DeviceOrientationEvent & {
  requestPermission?: () => Promise<"granted" | "denied">;
};

type Off = () => void;

function startGyro(root: HTMLElement): Off {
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

/** Accent of whatever was tapped, so a burst on a coach card takes its colour. */
function accentAt(target: EventTarget | null): string[] | undefined {
  const el = target instanceof Element ? target.closest<HTMLElement>("[style*='--c'], [style*='--accent'], [style*='--coach']") : null;
  if (!el) return undefined;
  const style = getComputedStyle(el);
  const color = (style.getPropertyValue("--c") || style.getPropertyValue("--accent") || style.getPropertyValue("--coach")).trim();
  return color ? [color, "#ffffff", color] : undefined;
}

function startTouch(root: HTMLElement, fx: Fx): Off {
  let down: { x: number; y: number; t: number } | null = null;

  const onDown = (event: PointerEvent) => {
    down = { x: event.clientX, y: event.clientY, t: performance.now() };
  };
  const onUp = (event: PointerEvent) => {
    if (!down) return;
    const moved = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const quick = performance.now() - down.t < 450;
    down = null;
    if (moved > 12 || !quick) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target?.closest("input, textarea, select, [data-no-burst]")) return;
    const touch = event.pointerType !== "mouse";
    const onControl = Boolean(target?.closest("a, button"));
    fx.burst(event.clientX, event.clientY, {
      count: touch ? (onControl ? 16 : 12) : 8,
      speed: touch ? 360 : 260,
      size: touch ? 7 : 5,
      colors: accentAt(target),
      life: 0.9,
    });
    if (touch) buzz(onControl ? 12 : 6);
  };
  const onTouchMove = (event: TouchEvent) => {
    const t = event.touches[0];
    if (t) fx.trail(t.clientX, t.clientY);
  };

  root.addEventListener("pointerdown", onDown, { passive: true });
  root.addEventListener("pointerup", onUp, { passive: true });
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  if (coarse) root.addEventListener("touchmove", onTouchMove, { passive: true });

  return () => {
    root.removeEventListener("pointerdown", onDown);
    root.removeEventListener("pointerup", onUp);
    root.removeEventListener("touchmove", onTouchMove);
  };
}

export function startSensors(root: HTMLElement, fx: Fx, { fine }: { fine: boolean }): Off {
  const offs: Off[] = [startTouch(root, fx)];
  // Gyro only where there is no mouse: desktops with sensors (some laptops) keep the cursor in charge.
  if (!fine) offs.push(startGyro(root));
  return () => offs.forEach((off) => off());
}
