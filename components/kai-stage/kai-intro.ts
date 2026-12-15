/**
 * First-launch intro for the Kai login stage: four coach dots light up with
 * glass notes, orbit, merge in a flash into the emblem, then "KAIFY AI".
 * The sound is synthesised with WebAudio (no files): an airy pad that swells
 * and resolves on a warm chord, in the spirit of a console start-up.
 */

export const KAI_INTRO_SEEN_KEY = "kaify.intro.v1";

type Ctx = { ctx: AudioContext; out: GainNode; echo: GainNode };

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
  // Long, dark hall: low-passed noise with a slow decay.
  const len = Math.floor(ctx.sampleRate * 5.5);
  const ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = ir.getChannelData(c);
    let lp = 0;
    for (let i = 0; i < len; i++) {
      lp += (Math.random() * 2 - 1 - lp) * (0.5 - (0.42 * i) / len);
      d[i] = lp * Math.pow(1 - i / len, 2.2) * 2;
    }
  }
  verb.buffer = ir;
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
  return { ctx, out: master, echo };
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
  const len = Math.floor(ctx.sampleRate * (dur + 0.2));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  const s = ctx.createBufferSource();
  const f = ctx.createBiquadFilter();
  const g = ctx.createGain();
  s.buffer = buf;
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
export function playKaiIntro(overlay: HTMLElement, onDone: () => void): IntroHandle {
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
          { opacity: 1, transform: "scale(1)", filter: "blur(0)" },
          { opacity: 0, transform: "scale(1.08)", filter: "blur(6px)" },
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
    if (withSound && audio) introSound(audio, audio.ctx.currentTime + 0.05);
    $("#ks-ibloom")?.animate(
      [{ opacity: 0, transform: "scale(.6)" }, { opacity: 1, transform: "scale(1)" }],
      { duration: 1600, easing: E, fill: "forwards" },
    );
    const dots = Array.from($("#ks-idots")?.children ?? []) as HTMLElement[];
    dots.forEach((d, i) => {
      const x = ROW[i];
      const ang = ((-90 + i * 90) * Math.PI) / 180;
      const cx = (Math.cos(ang) * 36).toFixed(1);
      const cy = (Math.sin(ang) * 36).toFixed(1);
      d.animate(
        [
          { opacity: 0, transform: `rotate(0deg) translate(${x}px,0px) scale(0)` },
          { opacity: 1, transform: `rotate(0deg) translate(${x}px,0px) scale(1.45)`, offset: 0.55 },
          { opacity: 1, transform: `rotate(0deg) translate(${x}px,0px) scale(1)` },
        ],
        { duration: 520, delay: 250 + i * 230, easing: E, fill: "forwards" },
      );
      d.animate(
        [
          { opacity: 1, transform: `rotate(0deg) translate(${x}px,0px) scale(1)` },
          { opacity: 1, transform: `rotate(0deg) translate(${cx}px,${cy}px) scale(1.15)`, offset: 0.28 },
          { opacity: 1, transform: `rotate(300deg) translate(${cx}px,${cy}px) scale(1.15)`, offset: 0.76 },
          { opacity: 1, transform: "rotate(360deg) translate(0px,0px) scale(.35)", offset: 0.91 },
          { opacity: 0, transform: "rotate(360deg) translate(0px,0px) scale(0)" },
        ],
        { duration: 1700, delay: 1500, easing: "cubic-bezier(.45,0,.2,1)", fill: "forwards" },
      );
    });
    timers.push(
      window.setTimeout(() => {
        $("#ks-iflash")?.animate([{ opacity: 0 }, { opacity: 0.95, offset: 0.12 }, { opacity: 0 }], {
          duration: 1100,
          easing: "ease-out",
          fill: "forwards",
        });
        $("#ks-ishock")?.animate(
          [{ opacity: 1, transform: "scale(.4)" }, { opacity: 0, transform: "scale(14)" }],
          { duration: 1300, easing: E, fill: "forwards" },
        );
      }, 3050),
    );
    const word = $("#ks-iword");
    Array.from(word?.children ?? []).forEach((l, i) =>
      (l as HTMLElement).animate(
        [
          { opacity: 0, filter: "blur(10px)", transform: "translateY(8px) scale(1.2)" },
          { opacity: 1, filter: "blur(0)", transform: "none" },
        ],
        { duration: 900, delay: 3250 + i * 70, easing: E, fill: "forwards" },
      ),
    );
    word?.animate(
      [{ letterSpacing: ".9em", paddingLeft: ".9em" }, { letterSpacing: ".34em", paddingLeft: ".34em" }],
      { duration: 1600, delay: 3250, easing: E, fill: "forwards" },
    );
    $("#ks-itag")?.animate([{ opacity: 0, transform: "translateY(6px)" }, { opacity: 1, transform: "none" }], {
      duration: 800,
      delay: 3900,
      easing: E,
      fill: "forwards",
    });
    $("#ks-irow")?.animate(
      [
        { opacity: 0, transform: "translateY(70px) scale(.2) rotate(-90deg)" },
        { opacity: 1, transform: "translateY(-4px) scale(1.1) rotate(8deg)", offset: 0.7 },
        { opacity: 1, transform: "none" },
      ],
      { duration: 1100, delay: 3150, easing: E, fill: "forwards" },
    );
    timers.push(window.setTimeout(finish, 5600));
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
  if (audio && audio.ctx.state === "running") run(true);
  else {
    overlay.classList.add("wait");
    overlay.addEventListener("click", onTap);
  }
  const skipBtn = $("#ks-iskip");
  const onSkip = (e: Event) => {
    e.stopPropagation();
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
      if (audio) {
        const ctx = audio.ctx;
        window.setTimeout(() => void ctx.close().catch(() => undefined), 8000);
      }
    },
  };
}

export function kaiIntroSeen(): boolean {
  try {
    return Boolean(localStorage.getItem(KAI_INTRO_SEEN_KEY));
  } catch {
    return true;
  }
}
