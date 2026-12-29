import { gsap } from "gsap";

/**
 * One full-screen canvas above the page (pointer-events: none) that draws
 * every particle effect: tap bursts, the finger light trail, Kai's level-up
 * sparks and the closing gem shower. It only runs while something is alive,
 * so an idle page costs nothing.
 */

type Shape = "gem" | "spark" | "dot";

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  shape: Shape;
  rot: number;
  spin: number;
  gravity: number;
  drag: number;
};

type TrailPoint = { x: number; y: number; t: number };

export type BurstOptions = {
  count?: number;
  colors?: readonly string[];
  speed?: number;
  size?: number;
  gravity?: number;
  shapes?: readonly Shape[];
  /** Direction bias in radians and how wide the cone is (2π = all round). */
  angle?: number;
  spread?: number;
  life?: number;
};

export type Fx = {
  burst: (x: number, y: number, options?: BurstOptions) => void;
  trail: (x: number, y: number) => void;
  destroy: () => void;
};

export const GEM_COLORS = ["#b48cff", "#7cc4ff", "#ffc861", "#ff8a3d", "#3ddc97", "#ffffff"] as const;
const TRAIL_MS = 420;
const MAX_PARTICLES = 420;

export function createFx(host: HTMLElement): Fx {
  const canvas = document.createElement("canvas");
  canvas.className = "home-fx";
  canvas.setAttribute("aria-hidden", "true");
  host.appendChild(canvas);
  const ctx = canvas.getContext("2d");
  const particles: Particle[] = [];
  const trail: TrailPoint[] = [];
  let width = 0;
  let height = 0;
  let dpr = 1;
  let running = false;
  let last = 0;

  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
  };
  resize();
  window.addEventListener("resize", resize);

  const drawGem = (p: Particle, alpha: number) => {
    if (!ctx) return;
    const s = p.size;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.7, -s * 0.2);
    ctx.lineTo(0, s);
    ctx.lineTo(-s * 0.7, -s * 0.2);
    ctx.closePath();
    ctx.fill();
    // Facet highlight.
    ctx.globalAlpha = alpha * 0.6;
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.moveTo(0, -s);
    ctx.lineTo(s * 0.7, -s * 0.2);
    ctx.lineTo(0, -s * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };

  const tick = () => {
    if (!ctx) return;
    const now = performance.now();
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0.016);
    last = now;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);
    ctx.globalCompositeOperation = "lighter";

    // Finger trail: a tapered ribbon of light that fades out behind the touch.
    while (trail.length && now - trail[0].t > TRAIL_MS) trail.shift();
    if (trail.length > 1) {
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      for (let i = 1; i < trail.length; i++) {
        const a = trail[i - 1];
        const b = trail[i];
        const k = 1 - (now - b.t) / TRAIL_MS;
        ctx.strokeStyle = `rgba(196, 166, 255, ${0.55 * k})`;
        ctx.lineWidth = 2 + 12 * k;
        ctx.shadowColor = "rgba(140, 82, 255, 0.9)";
        ctx.shadowBlur = 18 * k;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.shadowBlur = 0;
    }

    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.max) {
        particles.splice(i, 1);
        continue;
      }
      p.vx *= 1 - p.drag * dt;
      p.vy = p.vy * (1 - p.drag * dt) + p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.spin * dt;
      const k = 1 - p.life / p.max;
      const alpha = Math.min(1, k * 1.6);
      if (p.shape === "gem") {
        drawGem(p, alpha);
      } else if (p.shape === "spark") {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size * 0.35;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 0.05, p.y - p.vy * 0.05);
        ctx.stroke();
      } else {
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.5 * (0.4 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = "source-over";

    if (particles.length === 0 && trail.length === 0) stop();
  };

  function start() {
    if (running) return;
    running = true;
    last = 0;
    gsap.ticker.add(tick);
  }

  function stop() {
    if (!running) return;
    running = false;
    gsap.ticker.remove(tick);
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
  }

  const burst: Fx["burst"] = (x, y, options = {}) => {
    const {
      count = 18,
      colors = GEM_COLORS,
      speed = 420,
      size = 7,
      gravity = 900,
      shapes = ["gem", "spark", "dot"],
      angle = -Math.PI / 2,
      spread = Math.PI * 2,
      life = 1.1,
    } = options;
    const room = Math.max(0, MAX_PARTICLES - particles.length);
    for (let i = 0; i < Math.min(count, room); i++) {
      const a = angle + (Math.random() - 0.5) * spread;
      const v = speed * (0.35 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        life: 0,
        max: life * (0.6 + Math.random() * 0.6),
        size: size * (0.6 + Math.random() * 0.8),
        color: colors[Math.floor(Math.random() * colors.length)],
        shape: shapes[Math.floor(Math.random() * shapes.length)],
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 10,
        gravity,
        drag: 1.4,
      });
    }
    start();
  };

  const trailFn: Fx["trail"] = (x, y) => {
    trail.push({ x, y, t: performance.now() });
    if (trail.length > 40) trail.shift();
    start();
  };

  return {
    burst,
    trail: trailFn,
    destroy: () => {
      stop();
      window.removeEventListener("resize", resize);
      canvas.remove();
    },
  };
}

/** Short haptic tick on Android Chrome (iOS Safari has no Vibration API). */
export function buzz(pattern: number | number[]) {
  const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
  if (typeof nav.vibrate !== "function") return;
  if (nav.userActivation && !nav.userActivation.hasBeenActive) return;
  try {
    nav.vibrate(pattern);
  } catch {
    // Some embedded browsers throw; haptics are optional.
  }
}
