/**
 * First-launch intro for the Kai login stage: four coach dots light up with
 * glass notes, orbit, merge in a flash into the emblem, then "KAIFY AI".
 * The sound is synthesised with WebAudio (no files): an airy pad that swells
 * and resolves on a warm chord, in the spirit of a console start-up.
 */

export const KAI_INTRO_SEEN_KEY = "kaify.intro.v1";

type Ctx = { ctx: AudioContext; out: GainNode; echo: GainNode; noise: AudioBuffer; stop: () => void };

/** The last scheduled note has faded by then; the audio engine can close. */
const SOUND_MS = 16000;

function makeAudio(): Ctx | null {
  const C =
    window.AudioContext ??
    (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!C) return null;
  const ctx = new C();
  const master = ctx.createGain();
  const comp = ctx.createDynamicsCompressor();
  const verb = ctx.createConvolver();
  const wet = ctx.createGain();
  const tone = ctx.createBiquadFilter();
  master.gain.value = 0.5;
  wet.gain.value = 0.75;
  // One second of noise, looped by every breath.
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const nd = noise.getChannelData(0);
  for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  // Long, dark hall: low-passed noise with a slow decay. Half a million
  // samples in one go froze slow phones, so it is built in short slices and
  // joins the sound when it is done.
  const len = Math.floor(ctx.sampleRate * 5.5);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  let at = 0;
  let timer = 0;
  const lp = [0, 0];
  const data = [ir.getChannelData(0), ir.getChannelData(1)];
  const slice = () => {
    const until = performance.now() + 5;
    while (at < len && performance.now() < until) {
      const end = Math.min(len, at + 512);
      const env = Math.pow(1 - at / len, 2.2) * 2;
      const k = 0.5 - (0.42 * at) / len;
      for (let c = 0; c < 2; c++) {
        for (let i = at; i < end; i++) {
          lp[c] += (Math.random() * 2 - 1 - lp[c]) * k;
          data[c][i] = lp[c] * env;
        }
      }
      at = end;
    }
    if (at < len) timer = window.setTimeout(slice, 8);
    else verb.buffer = ir;
  };
  timer = window.setTimeout(slice, 0);
  tone.type = "lowpass";
  tone.frequency.value = 5200;
  master.connect(tone);
  tone.connect(comp);
  master.connect(verb);
  verb.connect(wet);
  wet.connect(comp);
  comp.connect(ctx.destination);
  // Slow ping-pong echo for the glass notes.
  const dl = ctx.createDelay(1);
  const dr = ctx.createDelay(1);
  const fb = ctx.createGain();
  const merge = ctx.createChannelMerger(2);
  const echo = ctx.createGain();
  dl.delayTime.value = 0.36;
  dr.delayTime.value = 0.54;
  fb.gain.value = 0.38;
  echo.gain.value = 0.5;
  echo.connect(dl);
  dl.connect(dr);
  dr.connect(fb);
  fb.connect(dl);
  dl.connect(merge, 0, 0);
  dr.connect(merge, 0, 1);
  merge.connect(master);
  const stop = () => {
    window.clearTimeout(timer);
    if (ctx.state !== "closed") void ctx.close().catch(() => undefined);
  };
  return { ctx, out: master, echo, noise, stop };
}

type VoiceOpts = { dur?: number; peak?: number; attack?: number; type?: OscillatorType; pan?: number; det?: number; to?: AudioNode };

function voice(a: Ctx, t: number, f: number, o: VoiceOpts = {}) {
  const { dur = 3, peak = 0.05, attack = 0.6, type = "sine", pan = 0, det = 0, to = a.out } = o;
  const osc = a.ctx.createOscillator();
  const g = a.ctx.createGain();
  const p = a.ctx.createStereoPanner();
  osc.type = type;
  osc.frequency.value = f;
  osc.detune.value = det;
  p.pan.value = pan;
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + attack);
  g.gain.setTargetAtTime(0, t + attack, dur / 4);
  osc.connect(g);
  g.connect(p);
  p.connect(to);
  osc.start(t);
  osc.stop(t + attack + dur * 1.6);
}

function breath(a: Ctx, t: number, dur: number, from: number, to: number, peak: number) {
  const { ctx, out } = a;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = a.noise;
  s.loop = true;
  f.type = "bandpass";
  f.Q.value = 0.7;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + dur * 0.85);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.8);
  g.gain.linearRampToValueAtTime(0, t + dur);
  s.connect(f);
  f.connect(g);
  g.connect(out);
  s.start(t);
  s.stop(t + dur + 0.1);
}

function swell(a: Ctx, t: number, notes: number[], dur: number, peak: number, open: [number, number]) {
  const { ctx, out } = a;
  const lp = ctx.createBiquadFilter();
  const g = ctx.createGain();
  lp.type = "lowpass";
  lp.Q.value = 0.4;
  lp.frequency.setValueAtTime(open[0], t);
  lp.frequency.exponentialRampToValueAtTime(open[1], t + dur * 0.55);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(peak, t + dur * 0.45);
  g.gain.setTargetAtTime(0, t + dur * 0.6, dur * 0.18);
  lp.connect(g);
  g.connect(out);
  notes.forEach((f, i) =>
    [-9, 0, 9].forEach((det, k) => {
      const osc = ctx.createOscillator();
      const pn = ctx.createStereoPanner();
      osc.type = k === 1 ? "triangle" : "sine";
      osc.frequency.value = f;
      osc.detune.value = det + (i % 2 ? 3 : -3);
      pn.pan.value = (k - 1) * 0.45;
      osc.connect(pn);
      pn.connect(lp);
      osc.start(t);
      osc.stop(t + dur * 1.8);
    }),
  );
}

function glass(a: Ctx, t: number, f: number, pan: number) {
  voice(a, t, f, { dur: 2.4, peak: 0.07, attack: 0.035, pan, to: a.echo });
  voice(a, t, f, { dur: 2.4, peak: 0.07, attack: 0.035, pan });
  voice(a, t, f * 1.5, { dur: 1.6, peak: 0.012, attack: 0.05, pan });
  voice(a, t, f * 2, { dur: 1, peak: 0.01, attack: 0.03, pan, det: 4 });
}

/** A♭maj9 rising from nothing, a glass note per dot, D♭maj9 bloom at the flash. */
function introSound(a: Ctx, t: number) {
  breath(a, t, 3.1, 260, 3800, 0.05);
  swell(a, t, [103.83, 155.56, 207.65, 261.63, 311.13], 3.6, 0.05, [180, 1500]);
  [622.25, 698.46, 830.61, 1046.5].forEach((f, i) => glass(a, t + 0.3 + i * 0.23, f, [-0.55, -0.2, 0.2, 0.55][i]));
  const hit = t + 2.98;
  breath(a, hit - 0.7, 0.9, 900, 7000, 0.045);
  swell(a, hit, [69.3, 103.83, 174.61, 261.63, 311.13, 415.3, 523.25], 6, 0.06, [400, 3400]);
  [1396.91, 1661.22, 2093].forEach((f, i) =>
    voice(a, hit + 0.08 + i * 0.06, f, { dur: 3.4, peak: 0.014, attack: 0.9, pan: [-0.6, 0, 0.6][i], det: i * 5 }),
  );
  voice(a, hit, 34.65, { dur: 2.4, peak: 0.16, attack: 0.25 });
}

const ROW = [-39, -13, 13, 39];
const E = "cubic-bezier(.2,.8,.2,1)";

export type IntroHandle = { skip: () => void; destroy: () => void };

/**
 * Plays the intro inside `overlay` (markup from kaiStageIntro). Browsers that
 * block sound until a tap get a "tap to start" state; skipping always works.
 */
export function playKaiIntro(
  overlay: HTMLElement,
  onDone: () => void,
  /** Settles when Kai's art is decoded: the curtain never opens on a half-drawn Kai. */
  artReady: Promise<unknown> = Promise.resolve(),
  /** The last frame stands still: the moment to do heavy work unseen. */
  onSettled: () => void = () => undefined,
): IntroHandle {
  const $ = (sel: string) => overlay.querySelector<HTMLElement>(sel);
  const timers: number[] = [];
  let audio: Ctx | null = null;
  let finished = false;
  let started = false;

  const finish = () => {
    if (finished) return;
    finished = true;
    timers.forEach((t) => window.clearTimeout(t));
    try {
      localStorage.setItem(KAI_INTRO_SEEN_KEY, "1");
    } catch {
      // Private mode: the intro may play again next time, which is fine.
    }
    overlay
      .animate(
        [
          { opacity: 1, transform: "scale(1)" },
          { opacity: 0, transform: "scale(1.08)" },
        ],
        { duration: 700, easing: "cubic-bezier(.4,0,.2,1)", fill: "forwards" },
      )
      .finished.then(() => overlay.classList.remove("on"))
      .catch(() => overlay.classList.remove("on"));
    onDone();
  };

  const run = (withSound: boolean) => {
    if (started) return;
    started = true;
    overlay.classList.remove("wait");
    // Building the notes takes a moment on a slow phone. The picture waits for
    // exactly what is left until the first note, so the two stay together.
    let lead = 0;
    if (withSound && audio) {
      const t = audio.ctx.currentTime + 0.12;
      introSound(audio, t);
      lead = Math.max(0, (t - audio.ctx.currentTime) * 1000);
      window.setTimeout(audio.stop, SOUND_MS);
    }
    $("#ks-ibloom")?.animate(
      [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }],
      { duration: 1600, delay: lead, easing: E, fill: "forwards" },
    );
    // One animation per element, never two: a browser keeps an element whose
    // transform has two animations on the main thread, and it freezes there
    // whenever the page is busy. So the dot travels and its core pops.
    const dots = Array.from($("#ks-idots")?.children ?? []) as HTMLElement[];
    dots.forEach((d, i) => {
      const x = ROW[i];
      const ang = ((-90 + i * 90) * Math.PI) / 180;
      const cx = (Math.cos(ang) * 36).toFixed(1);
      const cy = (Math.sin(ang) * 36).toFixed(1);
      d.firstElementChild?.animate(
        [
          { opacity: 0, transform: "scale(0)" },
          { opacity: 1, transform: "scale(1.45)", offset: 0.55 },
          { opacity: 1, transform: "scale(1)" },
        ],
        { duration: 520, delay: lead + 250 + i * 230, easing: E, fill: "both" },
      );
      d.animate(
        [
          { opacity: 1, transform: `rotate(0deg) translate(${x}px,0px) scale(1)` },
          { opacity: 1, transform: `rotate(0deg) translate(${cx}px,${cy}px) scale(1.15)`, offset: 0.28 },
          { opacity: 1, transform: `rotate(300deg) translate(${cx}px,${cy}px) scale(1.15)`, offset: 0.76 },
          { opacity: 1, transform: "rotate(360deg) translate(0px,0px) scale(.35)", offset: 0.91 },
          { opacity: 0, transform: "rotate(360deg) translate(0px,0px) scale(0)" },
        ],
        { duration: 1700, delay: lead + 1500, easing: "cubic-bezier(.45,0,.2,1)", fill: "both" },
      );
    });
    // Delays, not timers: the compositor keeps the flash on the beat even when
    // the page is still busy loading.
    $("#ks-iflash")?.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.12 }, { opacity: 0 }], {
      duration: 1100,
      delay: lead + 3050,
      easing: "ease-out",
      fill: "forwards",
    });
    $("#ks-ishock")?.animate(
      [{ opacity: 1, transform: "scale(.4)" }, { opacity: 0, transform: "scale(14)" }],
      { duration: 1300, delay: lead + 3050, easing: E, fill: "forwards" },
    );
    // The word closes up from wide tracking: each letter slides to its place.
    const letters = Array.from($("#ks-iword")?.children ?? []) as HTMLElement[];
    letters.forEach((l, i) => {
      const from = ((i - (letters.length - 1) / 2) * 0.56).toFixed(2);
      l.firstElementChild?.animate(
        [
          { opacity: 0, transform: "translateY(8px) scale(1.2)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 900, delay: lead + 3250 + i * 70, easing: E, fill: "forwards" },
      );
      l.animate([{ transform: `translateX(${from}em)` }, { transform: "translateX(0)" }], {
        duration: 1600,
        delay: lead + 3250,
        easing: E,
        fill: "both",
      });
    });
    $("#ks-itag")?.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
      duration: 800,
      delay: lead + 3900,
      easing: E,
      fill: "forwards",
    });
    $("#ks-irow")?.animate(
      [
        { opacity: 0, transform: "translateY(70px) scale(.2) rotate(-90deg)" },
        { opacity: 1, transform: "translateY(-4px) scale(1.1) rotate(8deg)", offset: 0.7 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 1100, delay: lead + 3150, easing: E, fill: "forwards" },
    );
    timers.push(window.setTimeout(onSettled, lead + 5000));
    timers.push(
      window.setTimeout(() => {
        // A slow network gets a little longer, never a stuck curtain.
        timers.push(window.setTimeout(finish, 4000));
        void artReady.then(finish, finish);
      }, lead + 5600),
    );
  };

  overlay.classList.add("on");
  try {
    audio = makeAudio();
  } catch {
    audio = null;
  }
  const onTap = (e: Event) => {
    if ((e.target as HTMLElement | null)?.id === "ks-iskip") return;
    if (audio) void audio.ctx.resume().then(() => run(true), () => run(false));
    else run(false);
  };
  overlay.classList.add("wait");
  overlay.addEventListener("click", onTap);
  // Sound already allowed: start on its own, once the page has stopped loading
  // and the first frames will not be dropped.
  if (audio && audio.ctx.state === "running") {
    overlay.classList.add("auto");
    whenQuiet(() => run(true), timers);
  }
  const skipBtn = $("#ks-iskip");
  const onSkip = (e: Event) => {
    e.stopPropagation();
    if (!started) audio?.stop();
    started = true;
    finish();
  };
  skipBtn?.addEventListener("click", onSkip);

  return {
    skip: finish,
    destroy: () => {
      timers.forEach((t) => window.clearTimeout(t));
      overlay.removeEventListener("click", onTap);
      skipBtn?.removeEventListener("click", onSkip);
      overlay.getAnimations({ subtree: true }).forEach((a) => a.cancel());
      // Leave the last chord time to ring out after a quick sign-in.
      if (audio) window.setTimeout(audio.stop, started ? 8000 : 0);
    },
  };
}

/** Runs `fn` after a few smooth frames in a row, or after 1.2 s regardless. */
function whenQuiet(fn: () => void, timers: number[]) {
  let done = false;
  const go = () => {
    if (done) return;
    done = true;
    fn();
  };
  timers.push(window.setTimeout(go, 1200));
  let last = performance.now();
  let calm = 0;
  const tick = (now: number) => {
    if (done) return;
    calm = now - last < 34 ? calm + 1 : 0;
    last = now;
    if (calm >= 6) go();
    else requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
}

/** Set on <html> before the first paint by KAI_INTRO_BOOT_SCRIPT. */
export const KAI_INTRO_PENDING_ATTR = "data-kai-intro";

/**
 * Runs inline, before React. Without it a first visitor on a slow phone sees
 * the sign-in form for seconds, then the intro covers it. The stage removes
 * the attribute when it takes over; the CSS cover also lifts by itself.
 */
export const KAI_INTRO_BOOT_SCRIPT = `try{if(!localStorage.getItem(${JSON.stringify(KAI_INTRO_SEEN_KEY)})&&!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.setAttribute(${JSON.stringify(KAI_INTRO_PENDING_ATTR)},"")}catch(e){}`;

export function kaiIntroSeen(): boolean {
  try {
    return Boolean(localStorage.getItem(KAI_INTRO_SEEN_KEY));
  } catch {
    return true;
  }
}
