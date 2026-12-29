import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { tilt } from "./sensors";

/**
 * The hero sky as a live WebGL aurora: domain-warped noise in Kai's violet,
 * Leo's blue and Alex's red, with twinkling stars. A finger or cursor pulls a
 * lens of light along, a tap sends a ripple through the sky, the phone's tilt
 * shifts the whole field, and it dims as the hero scrolls away. Resolution
 * adapts to the device so the frame budget holds. If WebGL is missing or the
 * context is lost, the CSS sky underneath simply stays.
 */

const VERT = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform float uPointerOn;
uniform vec2 uTilt;
uniform float uFade;
uniform vec4 uRipples[4];

// Without sin(): neighbouring cells must agree on a corner to the last bit, or
// the clouds break into visible blocks on some graphics chips.
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}

void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2(uv.x * aspect, uv.y);
  vec2 pointer = vec2(uPointer.x * aspect, uPointer.y);
  float t = uTime * 0.045;

  // Ripples bend the field before it is sampled.
  vec2 warp = vec2(0.0);
  float ring = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 r = uRipples[i];
    float age = uTime - r.z;
    if (r.w > 0.0 && age >= 0.0 && age < 2.4) {
      vec2 c = vec2(r.x * aspect, r.y);
      float d = distance(p, c);
      float front = age * 0.55;
      float band = exp(-pow((d - front) * 14.0, 2.0)) * (1.0 - age / 2.4) * r.w;
      ring += band;
      warp += normalize(p - c + 1e-4) * band * 0.04;
    }
  }

  vec2 q = p + uTilt * 0.12 + warp;
  // The cursor or finger drags the aurora a little toward itself.
  vec2 toPointer = pointer - q;
  q += toPointer * 0.18 * uPointerOn * exp(-dot(toPointer, toPointer) * 6.0);

  vec2 w = vec2(fbm(q * 1.6 + vec2(t, -t * 0.6)), fbm(q * 1.6 + vec2(-t * 0.8, t * 0.4) + 4.0));
  float n = fbm(q * 2.2 + w * 1.8 + vec2(0.0, t * 1.4));

  // Curtains of light, brighter high in the sky and to the right.
  float curtain = smoothstep(0.35, 0.95, n) * (0.35 + 0.9 * smoothstep(0.1, 1.0, uv.y));
  curtain *= 0.6 + 0.7 * smoothstep(0.0, 1.2, uv.x + 0.2);

  vec3 abyss = vec3(0.024, 0.012, 0.051);
  vec3 night = vec3(0.04, 0.02, 0.094);
  vec3 violet = vec3(0.55, 0.32, 1.0);
  vec3 blue = vec3(0.35, 0.66, 1.0);
  vec3 ember = vec3(1.0, 0.36, 0.38);

  vec3 col = mix(abyss, night, uv.y);
  vec3 tint = mix(violet, blue, smoothstep(0.45, 1.0, w.x) * 0.8);
  tint = mix(tint, ember, smoothstep(0.62, 0.9, w.y) * 0.45);
  col += tint * curtain * 0.58;

  // Lens of light under the pointer.
  float lens = exp(-dot(pointer - p, pointer - p) * 18.0) * uPointerOn;
  col += vec3(0.6, 0.45, 1.0) * lens * 0.35;
  col += vec3(0.75, 0.6, 1.0) * ring * 0.55;

  // Stars, twinkling, drifting slightly against the tilt.
  vec2 sp = (p + uTilt * 0.03) * 70.0;
  vec2 cell = floor(sp);
  float star = hash(cell);
  if (star > 0.985) {
    vec2 f = fract(sp) - 0.5;
    float twinkle = 0.5 + 0.5 * sin(uTime * (1.5 + star * 4.0) + star * 60.0);
    col += vec3(0.9, 0.85, 1.0) * smoothstep(0.08, 0.0, length(f)) * twinkle * (0.4 + uv.y * 0.6);
  }

  // Melt into the page at the bottom; dim as the hero scrolls away.
  col = mix(abyss, col, smoothstep(0.0, 0.28, uv.y));
  col = mix(abyss, col, uFade);
  gl_FragColor = vec4(col, 1.0);
}
`;

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) return null;
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    gl.deleteShader(shader);
    return null;
  }
  return shader;
}

export function startShader(root: HTMLElement): () => void {
  const hero = root.querySelector<HTMLElement>('[data-scene="hero"]');
  const canvas = hero?.querySelector<HTMLCanvasElement>("[data-hero-gl]");
  if (!hero || !canvas) return () => {};
  const gl = canvas.getContext("webgl", { antialias: false, alpha: false, powerPreference: "high-performance" });
  if (!gl || gl.isContextLost()) return () => {};

  const vs = compile(gl, gl.VERTEX_SHADER, VERT);
  const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
  const program = gl.createProgram();
  if (!vs || !fs || !program) return () => {};
  gl.attachShader(program, vs);
  gl.attachShader(program, fs);
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return () => {};
  gl.useProgram(program);

  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const aPos = gl.getAttribLocation(program, "aPos");
  gl.enableVertexAttribArray(aPos);
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0);

  const u = (name: string) => gl.getUniformLocation(program, name);
  const uRes = u("uRes");
  const uTime = u("uTime");
  const uPointer = u("uPointer");
  const uPointerOn = u("uPointerOn");
  const uTilt = u("uTilt");
  const uFade = u("uFade");
  const uRipples = u("uRipples");

  const ripples = new Float32Array(16);
  let rippleIndex = 0;
  const pointer = { x: 0.7, y: 0.6, on: 0 };
  const smooth = { x: 0.7, y: 0.6, on: 0 };
  let fade = 1;
  // A phone paints the sky at half the pixels and half the frames: the clouds
  // drift so slowly that nobody sees it, and the battery lasts longer.
  const phone = window.matchMedia("(pointer: coarse)").matches;
  let quality = phone ? 0.4 : 0.75;
  let visible = true;
  let lost = false;
  const t0 = performance.now();
  let slowFrames = 0;
  let lastFrame = 0;

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(window.devicePixelRatio || 1, 2) * quality;
    canvas.width = Math.max(1, Math.round(rect.width * scale));
    canvas.height = Math.max(1, Math.round(rect.height * scale));
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(canvas);

  const toLocal = (clientX: number, clientY: number) => {
    const rect = canvas.getBoundingClientRect();
    return { x: (clientX - rect.left) / rect.width, y: 1 - (clientY - rect.top) / rect.height };
  };

  const onMove = (event: PointerEvent) => {
    const p = toLocal(event.clientX, event.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.on = 1;
  };
  const onTouch = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!touch) return;
    const p = toLocal(touch.clientX, touch.clientY);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.on = 1;
  };
  const onLeave = () => {
    pointer.on = 0;
  };
  const onDown = (event: PointerEvent) => {
    const p = toLocal(event.clientX, event.clientY);
    const now = (performance.now() - t0) / 1000;
    ripples.set([p.x, p.y, now, 1], rippleIndex * 4);
    rippleIndex = (rippleIndex + 1) % 4;
  };

  hero.addEventListener("pointermove", onMove, { passive: true });
  hero.addEventListener("pointerdown", onDown, { passive: true });
  hero.addEventListener("pointerleave", onLeave, { passive: true });
  hero.addEventListener("touchmove", onTouch, { passive: true });
  hero.addEventListener("touchend", onLeave, { passive: true });

  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
  });
  io.observe(hero);

  const fadeTrigger = ScrollTrigger.create({
    trigger: hero,
    start: "top top",
    end: "bottom top",
    onUpdate: (self) => {
      fade = 1 - self.progress * 0.75;
    },
  });

  const onLost = (event: Event) => {
    event.preventDefault();
    lost = true;
    delete hero.dataset.gl;
  };
  canvas.addEventListener("webglcontextlost", onLost);

  const render = () => {
    if (!visible || lost || document.hidden) return;
    const now = performance.now();
    if (phone && now - lastFrame < 30) return;
    // Adapt resolution: sustained slow frames step the canvas down.
    if (lastFrame) {
      const dt = now - lastFrame;
      slowFrames = dt > (phone ? 50 : 24) ? slowFrames + 1 : Math.max(0, slowFrames - 1);
      if (slowFrames > 40 && quality > 0.3) {
        quality = Math.max(0.3, quality - 0.12);
        slowFrames = 0;
        resize();
      }
    }
    lastFrame = now;

    smooth.x += (pointer.x - smooth.x) * 0.08;
    smooth.y += (pointer.y - smooth.y) * 0.08;
    smooth.on += (pointer.on - smooth.on) * 0.05;
    gl.uniform2f(uRes, canvas.width, canvas.height);
    gl.uniform1f(uTime, (now - t0) / 1000);
    gl.uniform2f(uPointer, smooth.x, smooth.y);
    gl.uniform1f(uPointerOn, smooth.on);
    gl.uniform2f(uTilt, tilt.x, tilt.y);
    gl.uniform1f(uFade, fade);
    gl.uniform4fv(uRipples, ripples);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
  gsap.ticker.add(render);
  render();
  hero.dataset.gl = "on";

  return () => {
    gsap.ticker.remove(render);
    fadeTrigger.kill();
    io.disconnect();
    resizeObserver.disconnect();
    hero.removeEventListener("pointermove", onMove);
    hero.removeEventListener("pointerdown", onDown);
    hero.removeEventListener("pointerleave", onLeave);
    hero.removeEventListener("touchmove", onTouch);
    hero.removeEventListener("touchend", onLeave);
    canvas.removeEventListener("webglcontextlost", onLost);
    delete hero.dataset.gl;
    // The context stays alive so a later remount (e.g. a rotated tablet) can reuse it.
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
  };
}
