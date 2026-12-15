/**
 * Kai's animation engine for the login stage, ported from the approved v5
 * prototype. Plain DOM + one requestAnimationFrame loop, no React state, so
 * the 60 fps face never re-renders the form around it.
 *
 * The eyes and mouth are vector and redrawn every frame from a few numbers
 * (lid openness, lower-lid raise, mouth height), which is what keeps every
 * mood smooth and inside the artwork's eye sockets.
 */

export type KaiPose = "idle" | "lean" | "duck" | "peek" | "proud" | "hidden" | "sleep";
export type KaiEyes = "open" | "half" | "sly" | "closed" | "wide" | "happy" | "peek";
export type KaiMouth = "closed" | "open" | "grin" | "yawn" | "o";
export type KaiBrows = "none" | "worried" | "focus";

export type KaiEvent =
  | "hello"
  | "emailFocus"
  | "emailValid"
  | "emailInvalid"
  | "checking"
  | "codeSent"
  | "noAccount"
  | "secretFocus"
  | "secretBlur"
  | "wrong"
  | "success"
  | "expired"
  | "signup";

export type KaiLines = {
  hello: string;
  typeEmail: string;
  emailOk: string;
  checking: string;
  codeSent: string;
  notLooking: string;
  wrong: string;
  success: string;
  noAccount: string;
  expired: string;
  signup: string;
  wake: string;
  poke: string[];
};

export type KaiApi = {
  react: (event: KaiEvent) => void;
  speak: (text: string, ms?: number) => void;
  /** Swap the copy after a language change, including the line on screen. */
  setLines: (next: KaiLines) => void;
  typed: () => void;
  lookAtPoint: (x: number, y: number) => void;
  pose: (pose: KaiPose) => void;
  setReady: (ready: boolean) => void;
  destroy: () => void;
};

type Pt = readonly [number, number];
type EyeDef = {
  A: Pt; B: Pt; f: Pt; top: number; bot: number; shut: number; happy: number; look: Pt; hl: Pt;
};

const EYE: Record<"L" | "R", EyeDef> = {
  L: { A: [280.4, 143.2], B: [309.6, 142.3], f: [0.13, 0.8], top: 128.4, bot: 154.3, shut: 147.8, happy: 137.2, look: [3, 2.2], hl: [1.2, 0.8] },
  R: { A: [341.4, 143.6], B: [355.3, 141.8], f: [0.1, 0.8], top: 129.6, bot: 155.4, shut: 148.7, happy: 138.4, look: [1.6, 2.1], hl: [0.6, 0.7] },
};
/** [left open, left raise, right open, right raise] */
const MOODS: Record<KaiEyes, readonly [number, number, number, number]> = {
  open: [1, 0, 1, 0], half: [0.48, 0, 0.5, 0], sly: [0.62, 0, 0.64, 0], closed: [0, 0, 0, 0],
  wide: [1.12, 0, 1.1, 0], happy: [0.97, 0.9, 0.97, 0.9], peek: [0, 0, 0.82, 0],
};
const MOUTH_H: Record<KaiMouth, number> = { closed: 0, open: 6.5, grin: 8.5, yawn: 14, o: 4.5 };
const LIP: readonly Pt[] = [[285, 165.2], [300, 175], [318, 183], [341, 188]];
const COACH = ["#ff5c61", "#3ddc97", "#5aa9ff", "#a98bff"];
const TELE: ReadonlyArray<readonly [string, string]> = [
  ["4.2 km", "#5aa9ff"], ["1840 kcal", "#3ddc97"], ["+120 XP", "#a98bff"], ["3×8 squat", "#ff5c61"],
  ["128 g protein", "#3ddc97"], ["7h 40m", "#a98bff"], ["HRV 62 ms", "#ff5c61"], ["2.1 L", "#5aa9ff"],
  ["80 kg bench", "#ff5c61"], ["9412 steps", "#5aa9ff"],
];

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const bz = (t: number, a: number, b: number, c: number, d: number) => {
  const u = 1 - t;
  return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
};
const lip = (t: number): Pt => [
  bz(t, LIP[0][0], LIP[1][0], LIP[2][0], LIP[3][0]),
  bz(t, LIP[0][1], LIP[1][1], LIP[2][1], LIP[3][1]),
];
const ctrlY = (mid: number, A: Pt, B: Pt) => (mid * 8 - (A[1] + B[1])) / 6;

function eyePaths(E: EyeDef, o: number, r: number) {
  const { A, B } = E;
  const x1 = lerp(A[0], B[0], E.f[0]);
  const x2 = lerp(A[0], B[0], E.f[1]);
  const up = o >= 1 ? lerp(E.top, E.top - 4, (o - 1) / 0.2) : lerp(E.shut, E.top, o);
  let lo = lerp(E.bot, E.happy, r);
  if (lo < up + 0.25) lo = up + 0.25;
  const cu = ctrlY(up, A, B);
  const cl = ctrlY(lo, A, B);
  const upD = `M${A} C${x1},${cu} ${x2},${cu} ${B}`;
  const loD = `M${A} C${x1},${cl} ${x2},${cl} ${B}`;
  return { upD, loD, open: `${upD} C${x2},${cl} ${x1},${cl} ${A} Z`, gap: lo - up };
}

function ecgPath(off: number): string {
  const beat: Pt[] = [[0, 15], [12, 15], [15, 11.5], [18, 15], [22, 15], [24.5, 3], [27.5, 23.5], [30.5, 15], [38, 15], [42, 11], [46, 15]];
  let d = "";
  for (let k = -1; k < 3; k++) {
    for (const [x, y] of beat) d += `${d ? " L" : "M"}${(k * 46 + x - off).toFixed(1)},${y}`;
  }
  return d;
}

export function mountKaiEngine(root: HTMLElement, initialLines: KaiLines): KaiApi {
  const lines: KaiLines = { ...initialLines };
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T & Element>(sel);
  const id = <T extends Element = HTMLElement>(name: string) => q<T>(`#ks-${name}`);
  const kai = q(".kai") as HTMLElement;
  const say = q(".say") as HTMLElement;
  const sayText = q(".say span") as HTMLElement;
  const paws = q(".paws") as HTMLElement;
  const hud = q(".hud");
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const t = window.setTimeout(() => { timers.delete(t); fn(); }, ms);
    timers.add(t);
    return t;
  };
  const S = { sleeping: false, ready: false, won: false, bpm: 72, bpmTarget: 72, lastType: 0 };

  const set = (key: string, value: string) => { kai.dataset[key] = value; };
  const pose = (p: KaiPose) => set("pose", p);
  const eyes = (e: KaiEyes) => set("eyes", e);
  const brows = (b: KaiBrows) => set("brows", b);
  const blush = (on: boolean) => set("blush", on ? "on" : "off");
  const M = { mode: "closed" as KaiMouth, H: 0, talkUntil: 0 };
  const mouth = (m: KaiMouth) => { M.mode = m; };
  const pulse = (el: Element | null, cls: string, ms: number) => {
    if (!el) return;
    el.classList.remove(cls);
    void (el as HTMLElement).offsetWidth;
    el.classList.add(cls);
    later(() => el.classList.remove(cls), ms);
  };
  const buzz = (p: number | number[] = 6) => {
    const nav = navigator as Navigator & { userActivation?: { hasBeenActive: boolean } };
    if (nav.userActivation?.hasBeenActive) nav.vibrate?.(p);
  };
  const flap = () => pulse(kai, "flap", 1200);
  const wag = () => pulse(kai, "wag", 1700);
  const pawL = q(".paw.l");
  const pawR = q(".paw.r");
  let tapSide = 0;
  const tapPaw = () => pulse(tapSide++ % 2 ? pawR : pawL, "tap", 260);

  /* ---------- face ---------- */
  const eyeSt = { L: { o: 1, r: 0 }, R: { o: 1, r: 0 } };
  const look = { x: 0, y: 0, tx: 0, ty: 0, until: 0 };
  let blinkUntil = 0;
  const lookAt = (x: number, y: number, hold = 1500) => {
    look.tx = clamp(x, -1, 1);
    look.ty = clamp(y, -1, 1);
    look.until = performance.now() + hold;
  };
  const lookAtPoint = (cx: number, cy: number) => {
    const r = kai.getBoundingClientRect();
    lookAt((cx - (r.left + r.width * 0.6)) / 160, (cy - (r.top + r.height * 0.41)) / 160, 2200);
  };
  const eyeEls = (["L", "R"] as const).map((k) => ({
    k,
    clip: id(`e${k}c`), up: id(`e${k}up`), shade: id(`e${k}s`), lo: id(`e${k}lo`),
    iris: id(`iris${k}`), hi: id(`hi${k}`),
  }));
  const mouthEls = {
    g: id("mouthG"), p: id("mouthP"), clip: id("mClipP"), tongue: id("tongue"),
    fangs: [id("fang1"), id("fang2")], dimple: id("dimple"),
  };
  id("lipP")?.setAttribute("d", `M${LIP[0]} C${LIP[1]} ${LIP[2]} ${LIP[3]}`);

  function drawMouth(H: number, fangs: boolean, smile: number) {
    mouthEls.dimple?.setAttribute(
      "d",
      `M286.4,166.2 Q${283.4 - smile},${165.6 - smile * 0.4} ${282.2 - smile * 0.6},${162.4 - smile * 1.6}`,
    );
    if (!mouthEls.g) return;
    if (H < 0.35) { mouthEls.g.style.display = "none"; return; }
    mouthEls.g.style.display = "";
    const up: string[] = [];
    const lo: string[] = [];
    for (let i = 0; i <= 20; i++) {
      const t = i / 20;
      const [x, y] = lip(t);
      up.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      lo.push(`${x.toFixed(1)},${(y + H * Math.sin(Math.PI * Math.pow(t, 1.3))).toFixed(1)}`);
    }
    const d = `M${up.join(" L")} L${lo.reverse().join(" L")} Z`;
    mouthEls.p?.setAttribute("d", d);
    mouthEls.clip?.setAttribute("d", d);
    const [tx, ty] = lip(0.6);
    const tg = mouthEls.tongue;
    if (tg) {
      tg.setAttribute("cx", String(tx - 1));
      tg.setAttribute("cy", String(ty + H * 0.98));
      tg.setAttribute("rx", "8");
      tg.setAttribute("ry", String(Math.max(1, H * 0.45)));
    }
    [0.33, 0.8].forEach((t, i) => {
      const [x, y] = lip(t);
      const s = fangs ? 3.4 : 0;
      mouthEls.fangs[i]?.setAttribute(
        "d",
        s ? `M${(x - 1.7).toFixed(1)},${(y + 0.3).toFixed(1)} L${(x + 1.7).toFixed(1)},${(y + 0.9).toFixed(1)} L${(x + 0.2).toFixed(1)},${(y + s + 0.9).toFixed(1)} Z` : "",
      );
    });
  }

  let sayTimer = 0;
  let saying = "";
  const speak = (text: string, ms = 2800) => {
    saying = text;
    window.clearTimeout(sayTimer);
    say.classList.remove("on");
    later(() => {
      sayText.textContent = saying;
      say.classList.add("on");
      M.talkUntil = performance.now() + Math.min(1700, 380 + text.length * 45);
    }, 120);
    if (ms) sayTimer = later(() => say.classList.remove("on"), ms + 120);
  };
  const setLines = (next: KaiLines) => {
    const key = (Object.keys(next) as (keyof KaiLines)[]).find(
      (k) => k !== "poke" && lines[k] === saying,
    );
    const poke = lines.poke.indexOf(saying);
    const translated = key ? (next[key] as string) : next.poke[poke];
    Object.assign(lines, next);
    if (!saying || !translated) return;
    if (sayText.textContent === saying) sayText.textContent = translated;
    saying = translated;
  };

  /* ---------- background ---------- */
  const CH = { pts: [] as number[], n: 16, w: 400 };
  for (let i = 0; i <= CH.n; i++) CH.pts.push(70 + Math.sin(i * 0.9) * 22 + Math.sin(i * 2.3) * 10 - i * 1.6);
  CH.pts[CH.n] = CH.pts[0];
  const mk = (arr: number[]) => {
    let d = "";
    for (let k = 0; k < 2; k++) {
      arr.forEach((v, i) => {
        if (k && !i) return;
        d += `${d ? " L" : "M"}${(k * CH.w + (i / CH.n) * CH.w).toFixed(1)},${v.toFixed(1)}`;
      });
    }
    return d;
  };
  const line = mk(CH.pts);
  const line2 = mk(CH.pts.map((v, i) => 120 - (v - 70) * 0.5 - (i % 4) * 3));
  root.querySelectorAll(".chs").forEach((s) => {
    s.querySelector(".ln")?.setAttribute("d", line);
    s.querySelector(".ar")?.setAttribute("d", `${line} L800,170 L0,170 Z`);
    s.querySelector(".ln2")?.setAttribute("d", line2);
  });
  const chartY = (u: number) => {
    const x = ((u % CH.w) + CH.w) % CH.w;
    const f = (x / CH.w) * CH.n;
    const i = Math.floor(f);
    return lerp(CH.pts[i], CH.pts[Math.min(CH.n, i + 1)], f - i);
  };
  const embers = id("embers");
  if (embers && !embers.childElementCount) {
    for (let i = 0; i < 9; i++) {
      const x = 4 + Math.random() * 40;
      const d = (9 + Math.random() * 9).toFixed(1);
      const w = (-Math.random() * 18).toFixed(1);
      const dx = Math.random() * 30;
      const sc = (0.5 + Math.random() * 0.7).toFixed(2);
      for (const [px, drift] of [[x, -dx], [100 - x, dx]]) {
        const e = document.createElement("i");
        e.style.cssText = `left:${px.toFixed(1)}%;--d:${d}s;--w:${w}s;--x:${drift.toFixed(0)}px;transform:scale(${sc})`;
        embers.appendChild(e);
      }
    }
  }
  const week = id("week");
  if (week && !week.childElementCount) {
    [16, 21, 13, 19].forEach((h, i) => {
      const b = document.createElement("i");
      b.className = "coach";
      b.style.cssText = `--h:${h}px;--d:${0.2 + i * 0.08}s;--c:${COACH[i]}`;
      week.appendChild(b);
    });
  }
  let teleI = 0;
  const tele = id("tele");
  const teleSpawn = () => {
    if (document.hidden || reduce || !tele) return;
    const top = (14 + Math.random() * 24).toFixed(0);
    const side = (4 + Math.random() * 10).toFixed(0);
    for (const edge of ["left", "right"] as const) {
      const [txt, c] = TELE[teleI++ % TELE.length];
      const s = document.createElement("span");
      s.style.cssText = `${edge}:${side}%;top:${top}%;--c:${c}`;
      const dot = document.createElement("i");
      const label = document.createTextNode(txt);
      if (edge === "left") s.append(dot, label); else s.append(label, dot);
      tele.appendChild(s);
      later(() => s.remove(), 5600);
    }
  };
  const teleTimer = window.setInterval(teleSpawn, 2600);
  const shoot = () => {
    const a = id("streak");
    const b = id("streak2");
    if (a && b && !reduce) {
      const top = `${6 + Math.random() * 18}%`;
      const x = `${-30 - Math.random() * 15}%`;
      a.style.left = x; a.style.top = top;
      b.style.right = x; b.style.top = top; b.style.left = "auto";
      pulse(a, "go", 1150); pulse(b, "go", 1150);
    }
    later(shoot, 7000 + Math.random() * 6000);
  };
  later(shoot, 3500);

  /* ---------- main loop ---------- */
  const ecg = id("ecg");
  const heart = id("heart");
  const bpm = id("bpm");
  const chs = q(".chs");
  const chartBox = id("chartBox");
  const cdots = [id("cdotL"), id("cdotR")];
  let last = performance.now();
  let phase = 0;
  let beatSeen = 0;
  let raf = 0;
  const frame = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (now > look.until && !S.sleeping) { look.tx *= 0.96; look.ty *= 0.96; }
    look.x += (look.tx - look.x) * Math.min(1, dt * 9);
    look.y += (look.ty - look.y) * Math.min(1, dt * 9);
    const sleeping = kai.dataset.pose === "sleep";
    const mood = sleeping ? MOODS.closed : MOODS[(kai.dataset.eyes as KaiEyes) || "open"] ?? MOODS.open;
    const blinking = now < blinkUntil;
    eyeEls.forEach((el, n) => {
      const j = n * 2;
      const st = eyeSt[el.k];
      const to = blinking && mood[j] > 0.2 ? 0 : mood[j];
      const speed = blinking || (st.o < 0.1 && to > 0.5 && now < blinkUntil + 160) ? 30 : sleeping ? 2.2 : 13;
      st.o += (to - st.o) * Math.min(1, dt * speed);
      st.r += (mood[j + 1] - st.r) * Math.min(1, dt * 10);
      const E = EYE[el.k];
      const p = eyePaths(E, st.o, st.r);
      el.clip?.setAttribute("d", p.open);
      el.up?.setAttribute("d", p.upD);
      el.shade?.setAttribute("d", p.upD);
      if (el.lo) {
        el.lo.setAttribute("d", p.loD);
        el.lo.style.opacity = String(clamp((p.gap - 1) / 5, 0, 1) * 0.9);
      }
      el.up?.setAttribute("stroke-width", String((el.k === "L" ? 2.5 : 2.2) + Math.min(1, p.gap / 8) * 0.7));
      el.iris?.setAttribute("transform", `translate(${(look.x * E.look[0]).toFixed(2)} ${(look.y * E.look[1]).toFixed(2)})`);
      el.hi?.setAttribute("transform", `translate(${(look.x * E.hl[0]).toFixed(2)} ${(look.y * E.hl[1]).toFixed(2)})`);
    });
    let target = MOUTH_H[M.mode] ?? 0;
    if (M.mode === "closed" && now < M.talkUntil) {
      target = 2 + 4 * Math.abs(Math.sin(now / 72) * Math.sin(now / 131 + 1));
    }
    M.H += (target - M.H) * Math.min(1, dt * (M.mode === "yawn" ? 3 : 16));
    drawMouth(M.H, M.mode === "grin" && M.H > 4, kai.dataset.eyes === "happy" ? 1 : 0);

    S.bpm += (S.bpmTarget - S.bpm) * Math.min(1, dt * 2);
    if (S.bpmTarget > 72 && now - S.lastType > 1600 && !S.won) S.bpmTarget = Math.max(72, S.bpmTarget - dt * 3.5);
    phase += (dt * S.bpm) / 60;
    ecg?.setAttribute("d", ecgPath((phase % 1) * 46));
    const b = Math.floor(phase);
    if (b !== beatSeen) {
      beatSeen = b;
      pulse(heart, "beat", 300);
      if (bpm) bpm.textContent = String(Math.round(S.bpm));
    }
    const anim = chs?.getAnimations()[0];
    const ct = anim?.currentTime;
    if (typeof ct === "number" && chartBox) {
      const off = ((ct % 28000) / 28000) * CH.w;
      const py = `${(chartY(0.44 * 200 + off) / 170) * chartBox.clientHeight}px`;
      cdots.forEach((d) => { if (d) d.style.top = py; });
    }
    raf = requestAnimationFrame(frame);
  };
  raf = requestAnimationFrame(frame);

  /* ---------- idle life ---------- */
  const blink = (double: boolean) => {
    blinkUntil = performance.now() + 110;
    if (double) later(() => { blinkUntil = performance.now() + 100; }, 260);
  };
  const typingNow = () => document.activeElement?.tagName === "INPUT";
  const blinkLoop = () => later(() => {
    if (!S.sleeping && ["open", "sly", "wide"].includes(kai.dataset.eyes ?? "")) blink(Math.random() < 0.22);
    blinkLoop();
  }, 2600 + Math.random() * 3000);
  blinkLoop();
  const drum = () => [pawL, pawR, pawL, pawR].forEach((p, i) => later(() => pulse(p, "tap", 260), i * 150));
  const idleLoop = () => later(() => {
    if (S.ready && !S.sleeping && !reduce && !typingNow()) {
      const r = Math.random();
      if (r < 0.28) pulse(kai, "flutter", 950);
      else if (r < 0.52) lookAt(Math.random() * 2 - 1, Math.random() * 0.8 - 0.5, 1400);
      else if (r < 0.7) drum();
      else if (r < 0.82) wag();
      else {
        eyes("sly");
        mouth("closed");
        later(() => { if (kai.dataset.eyes === "sly") eyes("open"); }, 1300);
      }
    }
    idleLoop();
  }, 3000 + Math.random() * 3500);
  idleLoop();

  let doze = 0;
  const arm = () => { window.clearTimeout(doze); doze = later(fallAsleep, 15000); };
  function fallAsleep() {
    if (!S.ready || S.won || typingNow()) { arm(); return; }
    mouth("yawn"); eyes("half"); say.classList.remove("on");
    later(() => {
      mouth("closed"); eyes("closed"); S.sleeping = true;
      root.classList.add("sleeping"); pose("sleep"); lookAt(0, 0.5, 99999);
    }, 1600);
  }
  const wake = () => {
    arm();
    if (!S.sleeping) return;
    S.sleeping = false;
    root.classList.remove("sleeping");
    pose("idle"); eyes("wide"); look.until = 0;
    pulse(kai, "startle", 650); flap(); mouth("o");
    later(() => { eyes("open"); mouth("closed"); speak(lines.wake); }, 700);
  };
  const onMove = (e: PointerEvent) => {
    if (S.sleeping || !S.ready) return;
    const r = root.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5;
    if (!typingNow()) {
      kai.style.setProperty("--tilt", `${(x * 3).toFixed(2)}deg`);
      kai.style.setProperty("--tx", `${(x * 8).toFixed(1)}px`);
      if (kai.dataset.eyes !== "closed") lookAtPoint(e.clientX, e.clientY);
    }
    if (hud) hud.style.transform = `translate(${(-x * 6).toFixed(1)}px,0)`;
  };
  const onLeave = () => {
    kai.style.setProperty("--tilt", "0deg");
    kai.style.setProperty("--tx", "0px");
    if (hud) hud.style.transform = "";
  };
  root.addEventListener("pointermove", onMove);
  root.addEventListener("pointerleave", onLeave);
  const wakeEvents = ["pointerdown", "keydown", "focusin"] as const;
  wakeEvents.forEach((ev) => root.addEventListener(ev, wake));

  const hit = q(".kai-hit");
  const onPoke = () => {
    if (S.sleeping || !S.ready) return;
    buzz(); pulse(id("smoke"), "go", 1700); pulse(kai, "glow", 1200); pulse(kai, "hop", 700); flap();
    mouth("grin"); eyes("happy"); blush(true);
    later(() => { mouth("closed"); eyes("open"); blush(false); }, 1300);
    if (lines.poke.length) later(() => speak(lines.poke[Math.floor(Math.random() * lines.poke.length)]), 500);
  };
  hit?.addEventListener("click", onPoke);

  /* ---------- reactions the form asks for ---------- */
  const reset = () => { mouth("closed"); brows("none"); };
  const react = (event: KaiEvent) => {
    switch (event) {
      case "hello":
        flap(); speak(lines.hello, 3000); mouth("closed");
        break;
      case "emailFocus":
        pose("lean");
        break;
      case "emailValid":
        eyes("happy"); mouth("grin"); blush(true); pulse(kai, "glow", 1200); wag(); speak(lines.emailOk, 1500); buzz();
        later(() => { if (kai.dataset.eyes === "happy") eyes("open"); mouth("closed"); blush(false); }, 1100);
        break;
      case "emailInvalid":
        pulse(kai, "no", 700); eyes("half"); brows("worried"); mouth("o");
        later(() => { if (kai.dataset.eyes === "half") eyes("open"); reset(); }, 1600);
        buzz();
        break;
      case "checking":
        pose("lean"); eyes("open"); lookAt(0, 0.6, 900); speak(lines.checking, 1000);
        break;
      case "codeSent":
        pose("proud"); pulse(kai, "glow", 1200); flap(); speak(lines.codeSent, 1400);
        break;
      case "noAccount":
        pose("peek"); eyes("half"); brows("worried"); mouth("o"); pulse(kai, "no", 700); buzz([12, 50, 12]);
        speak(lines.noAccount, 3600);
        later(() => mouth("closed"), 900);
        break;
      case "secretFocus":
        pose("duck"); eyes("closed"); paws.classList.add("grip"); speak(lines.notLooking, 1600);
        break;
      case "secretBlur":
        paws.classList.remove("grip"); pose("idle"); eyes("open");
        break;
      case "wrong":
        pose("peek"); eyes("half"); brows("worried"); mouth("o"); pulse(kai, "no", 700); speak(lines.wrong); buzz();
        later(reset, 1400);
        break;
      case "success":
        S.won = true; root.classList.add("win"); paws.classList.remove("grip");
        pose("proud"); eyes("happy"); mouth("grin"); blush(true); brows("none");
        pulse(kai, "glow", 1200); pulse(id("smoke"), "go", 1700); flap(); wag(); buzz(); paws.classList.add("lift");
        S.bpmTarget = 124; S.lastType = performance.now();
        speak(lines.success, 3200);
        later(() => { paws.classList.remove("lift"); flap(); }, 1300);
        break;
      case "expired":
        paws.classList.remove("grip"); pose("idle"); eyes("half"); brows("worried"); mouth("closed");
        pulse(kai, "no", 700); speak(lines.expired, 3800);
        break;
      case "signup":
        pose("proud"); eyes("happy"); mouth("grin"); blush(true); brows("none"); flap(); wag(); paws.classList.add("lift");
        speak(lines.signup, 2200);
        later(() => { paws.classList.remove("lift"); pose("idle"); eyes("open"); mouth("closed"); blush(false); }, 1800);
        break;
    }
  };

  return {
    react,
    speak,
    setLines,
    lookAtPoint,
    pose,
    typed: () => {
      S.lastType = performance.now();
      S.bpmTarget = Math.min(118, S.bpmTarget + 3.6);
      tapPaw();
      pulse(kai, "nod", 300);
    },
    setReady: (ready) => {
      S.ready = ready;
      if (ready) arm();
    },
    destroy: () => {
      cancelAnimationFrame(raf);
      window.clearInterval(teleTimer);
      timers.forEach((t) => window.clearTimeout(t));
      timers.clear();
      root.removeEventListener("pointermove", onMove);
      root.removeEventListener("pointerleave", onLeave);
      wakeEvents.forEach((ev) => root.removeEventListener(ev, wake));
      hit?.removeEventListener("click", onPoke);
    },
  };
}
