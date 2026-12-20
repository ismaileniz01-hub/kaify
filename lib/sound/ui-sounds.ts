/**
 * The app's "moment" sounds: the day's first open, page arrivals and the
 * soft chimes as cards land. All synthesised with Web Audio, no files.
 *
 * They share one AudioContext with lib/use-sound.ts and follow the same
 * "kaify-sfx-enabled" setting. Every call is fire-and-forget: if audio is
 * unavailable, blocked or switched off, nothing happens and nothing throws.
 */

const AUDIO_CTX_KEY = "kaify-audio-ctx";
const SFX_KEY = "kaify-sfx-enabled";

export type PageSound = "messages" | "analytics";

type AudioCtor = typeof AudioContext;
/** The window as the shared sound code sees it: one context, older WebKit's name for it. */
type SoundWindow = Window & {
  [AUDIO_CTX_KEY]?: AudioContext;
  webkitAudioContext?: AudioCtor;
};

/** The user's "sound effects" setting; on unless they turned it off. */
export function sfxEnabled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(SFX_KEY) !== "false";
  } catch {
    return true;
  }
}

function audioContext(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const shared: SoundWindow = window;
  const existing = shared[AUDIO_CTX_KEY];
  if (existing && existing.state !== "closed") return existing;
  const Ctor: AudioCtor | undefined =
    window.AudioContext ?? shared.webkitAudioContext;
  if (!Ctor) return null;
  // iOS 16.4+: "ambient" keeps these sounds under the ring/silent switch and
  // mixes them with the user's music instead of pausing it.
  try {
    const session = (navigator as Navigator & { audioSession?: { type?: string } }).audioSession;
    if (session && session.type !== "ambient") session.type = "ambient";
  } catch {
    // Older WebKit: no audio session API.
  }
  try {
    const ctx = new Ctor();
    shared[AUDIO_CTX_KEY] = ctx;
    return ctx;
  } catch {
    return null;
  }
}

function isRunning(ctx: AudioContext): boolean {
  return ctx.state === "running";
}

/**
 * True when sound can start right now, without a tap. Inside the app it can:
 * Capacitor lifts the WebView's "user gesture" rule on iOS and Android. A
 * plain browser usually says no until the user touches the page.
 */
export async function canPlaySoundNow(timeoutMs = 400): Promise<boolean> {
  const ctx = audioContext();
  if (!ctx) return false;
  if (isRunning(ctx)) return true;
  try {
    await Promise.race([ctx.resume(), new Promise((resolve) => setTimeout(resolve, timeoutMs))]);
  } catch {
    return false;
  }
  return isRunning(ctx);
}

/** A context ready to play into, or null when sound should stay quiet. */
function ready(): AudioContext | null {
  if (!sfxEnabled() || (typeof document !== "undefined" && document.hidden)) return null;
  const ctx = audioContext();
  if (!ctx) return null;
  if (ctx.state === "suspended") void ctx.resume().catch(() => undefined);
  return ctx;
}

// One soft hall per context: a dry path plus a short decaying-noise reverb.
const buses = new WeakMap<AudioContext, AudioNode>();

function bus(ctx: AudioContext): AudioNode {
  const cached = buses.get(ctx);
  if (cached) return cached;
  const master = ctx.createGain();
  master.gain.value = 0.55;
  master.connect(ctx.destination);
  const rate = ctx.sampleRate;
  const impulse = ctx.createBuffer(2, Math.floor(rate * 2.6), rate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    const n = data.length;
    for (let i = 0; i < n; i++) {
      const fall = 1 - i / n;
      data[i] = (Math.random() * 2 - 1) * fall * fall * fall;
    }
  }
  const verb = ctx.createConvolver();
  verb.buffer = impulse;
  const wet = ctx.createGain();
  wet.gain.value = 0.6;
  verb.connect(wet).connect(master);
  const input = ctx.createGain();
  input.connect(master);
  input.connect(verb);
  buses.set(ctx, input);
  return input;
}

/** A glassy bell: a sine with two quieter, faster-fading overtones. */
function bell(ctx: AudioContext, out: AudioNode, freq: number, at: number, gain: number, length: number) {
  [1, 2.76, 5.4].forEach((ratio, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain / (1 + i * 3), at + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length / (1 + i));
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + length);
  });
}

// One second of white noise per context, made once and reused (looped) by every swell.
const noises = new WeakMap<AudioContext, AudioBuffer>();

function noise(ctx: AudioContext): AudioBuffer {
  const cached = noises.get(ctx);
  if (cached) return cached;
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, rate, rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  noises.set(ctx, buffer);
  return buffer;
}

/**
 * Builds the reverb and the noise ahead of time (a few hundred thousand
 * samples), so the first sound does not cost the phone a frame mid-animation.
 */
export function prepareSound(): void {
  if (!sfxEnabled()) return;
  const ctx = audioContext();
  if (!ctx) return;
  try {
    bus(ctx);
    noise(ctx);
  } catch {
    // Nothing to prepare: the sounds stay silent.
  }
}

/** Airy filtered noise that rises in pitch: the "whoosh" under a transition. */
function swell(ctx: AudioContext, out: AudioNode, at: number, length: number, gain: number, from = 300, to = 5600) {
  const src = ctx.createBufferSource();
  src.buffer = noise(ctx);
  src.loop = true;
  const band = ctx.createBiquadFilter();
  band.type = "bandpass";
  band.Q.value = 1.4;
  band.frequency.setValueAtTime(from, at);
  band.frequency.exponentialRampToValueAtTime(to, at + length);
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + length * 0.9);
  env.gain.linearRampToValueAtTime(0, at + length + 0.35);
  src.connect(band).connect(env).connect(out);
  src.start(at);
  src.stop(at + length + 0.4);
}

/** A warm chord that opens up and fades slowly. */
function pad(ctx: AudioContext, out: AudioNode, freqs: readonly number[], at: number, peak: number, length: number) {
  freqs.forEach((freq, i) => {
    (["sine", "triangle"] as const).forEach((type, k) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = k ? 6 : -6;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.setValueAtTime(500, at);
      low.frequency.linearRampToValueAtTime(2600, at + 0.6);
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(peak / (1 + i * 0.3), at + 0.25);
      env.gain.exponentialRampToValueAtTime(0.0001, at + length);
      osc.connect(low).connect(env).connect(out);
      osc.start(at);
      osc.stop(at + length + 0.1);
    });
  });
}

/** Places a sound left or right where the device can; straight through where it cannot. */
function panned(ctx: AudioContext, out: AudioNode, pan: number): AudioNode {
  if (typeof ctx.createStereoPanner !== "function") return out;
  const node = ctx.createStereoPanner();
  node.pan.value = pan;
  node.connect(out);
  return node;
}

/**
 * A crystal chime: a soft-attack sine with a quiet octave and a faint
 * inharmonic shimmer, long and gentle, so it rings like glass rather than
 * clicks. The console-startup kind of tone.
 */
function crystal(ctx: AudioContext, out: AudioNode, freq: number, at: number, gain: number, length: number) {
  ([
    [1, 1, length],
    [2, 0.28, length * 0.6],
    [4.07, 0.08, length * 0.3],
  ] as const).forEach(([ratio, level, decay]) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq * ratio;
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain * level, at + 0.012);
    env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
    osc.connect(env).connect(out);
    osc.start(at);
    osc.stop(at + decay + 0.05);
  });
}

/** A warm, wide chord that blooms slowly: sine and triangle pairs, detuned, spread left and right. */
function bloomPad(ctx: AudioContext, out: AudioNode, freqs: readonly number[], at: number, peak: number, length: number) {
  freqs.forEach((freq, i) => {
    const side = panned(ctx, out, i % 2 ? 0.5 : -0.5);
    const low = ctx.createBiquadFilter();
    low.type = "lowpass";
    low.frequency.setValueAtTime(400, at);
    low.frequency.exponentialRampToValueAtTime(3000, at + 0.9);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(peak / (1 + i * 0.2), at + 0.4);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    low.connect(env).connect(side);
    (["sine", "triangle"] as const).forEach((type, k) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = k ? 7 : -7;
      osc.connect(low);
      osc.start(at);
      osc.stop(at + length + 0.1);
    });
  });
}

/** A high shimmer that hangs over the chord, with a slow vibrato. */
function shimmer(ctx: AudioContext, out: AudioNode, freqs: readonly number[], at: number, gain: number, length: number) {
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 5.2;
  const depth = ctx.createGain();
  depth.gain.value = 9; // cents
  lfo.connect(depth);
  lfo.start(at);
  lfo.stop(at + length + 0.1);
  freqs.forEach((freq, i) => {
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.value = freq;
    depth.connect(osc.detune);
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(gain, at + 0.5 + i * 0.1);
    env.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(env).connect(panned(ctx, out, i % 2 ? 0.7 : -0.7));
    osc.start(at);
    osc.stop(at + length + 0.1);
  });
}

/** A soft low swell under the opening: felt more than heard, with no click. */
function subSwell(ctx: AudioContext, out: AudioNode, freq: number, at: number, gain: number, length: number) {
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.value = freq;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0, at);
  env.gain.linearRampToValueAtTime(gain, at + 0.25);
  env.gain.exponentialRampToValueAtTime(0.0001, at + length);
  osc.connect(env).connect(out);
  osc.start(at);
  osc.stop(at + length + 0.1);
}

function play(draw: (ctx: AudioContext, out: AudioNode, now: number) => void): void {
  const ctx = ready();
  if (!ctx) return;
  try {
    draw(ctx, bus(ctx), ctx.currentTime + 0.02);
  } catch {
    // Audio failed: the moment simply stays silent.
  }
}

const E_MAJOR_9 = [164.81, 246.94, 311.13, 369.99, 493.88] as const;
/** One crystal chime per coach light, rising through E major: E5, G#5, B5, E6. */
const LOCK_TONES = [659.25, 830.61, 987.77, 1318.51] as const;
/** Where each light lands: Alex and Leo on the left, Maya and Kai on the right. */
const LOCK_PAN = [-0.6, 0.6, -0.6, 0.6] as const;
/** E major add9, low to high and spread wide: warm, open, unresolved. */
const PORTAL_CHORD = [82.41, 123.47, 164.81, 207.65, 246.94, 369.99] as const;
const PORTAL_SHIMMER = [1318.51, 1975.53] as const;
const PORTAL_SPARKLE = [1318.51, 1661.22, 1975.53, 2637.02, 3322.44] as const;
const CARD_STEPS = [1318.51, 1479.98, 1661.22, 1975.53, 2217.46] as const;

/** The four coach lights lock on: a soft crystal chime each, rising, from where it lands. */
export function playArrivalLand(gap = 0.065): void {
  play((ctx, out, now) =>
    LOCK_TONES.forEach((freq, i) => crystal(ctx, panned(ctx, out, LOCK_PAN[i]), freq, now + i * gap, 0.085, 2.2)),
  );
}

/**
 * The welcome sound (original, synthesised here; no recording is used). It
 * aims for the feel of a games console starting up: while the lights circle,
 * a low warm hum and soft air rise; as the portal breaks open (about 0.6 s
 * in), a wide E major add9 chord blooms in two layers over a deep swell, a
 * shimmer hangs above it and a slow run of crystal chimes falls through the
 * reverb, fading over about five seconds.
 */
export function playArrivalOpen(): void {
  play((ctx, out, now) => {
    const hit = now + 0.6;
    swell(ctx, out, now, 0.66, 0.07, 250, 6500);
    subSwell(ctx, out, 41.2, hit - 0.1, 0.24, 3.4);
    bloomPad(ctx, out, PORTAL_CHORD, hit, 0.04, 4.6);
    // A softer layer an octave up, slower and longer: the "halo" of the chord.
    bloomPad(ctx, out, PORTAL_CHORD.slice(2).map((f) => f * 2), hit + 0.25, 0.016, 5.2);
    shimmer(ctx, out, PORTAL_SHIMMER, hit + 0.1, 0.014, 4.2);
    PORTAL_SPARKLE.forEach((freq, i) =>
      crystal(ctx, panned(ctx, out, -0.6 + i * 0.3), freq, hit + 0.16 + i * 0.11, 0.032, 2.2),
    );
  });
}

const VISITED_KEY = "kaify-page-sound:";

/**
 * True the first time a page is opened since the app was launched, false on
 * every return after that, so the arrival sound plays once and later visits
 * stay quiet. Kept in sessionStorage: a fresh launch starts over.
 */
export function claimFirstVisit(page: PageSound): boolean {
  if (typeof window === "undefined") return false;
  try {
    const key = VISITED_KEY + page;
    if (window.sessionStorage.getItem(key)) return false;
    window.sessionStorage.setItem(key, "1");
    return true;
  } catch {
    return false; // no storage: stay quiet rather than ring on every visit
  }
}

const lastPage = new Map<PageSound, number>();

/** Analysis sounds play at about half their original volume (-6 dB). */
const ANALYTICS_LEVEL = 0.5;

/** Arriving on a page: Messages gets a light two-note chime, Analysis the full one. */
export function playPageSound(page: PageSound): void {
  const now = Date.now();
  if (now - (lastPage.get(page) ?? 0) < 700) return; // React may mount twice
  lastPage.set(page, now);
  play((ctx, out, at) => {
    if (page === "messages") {
      swell(ctx, out, at, 0.28, 0.035, 500, 3800);
      bell(ctx, out, 987.77, at + 0.12, 0.07, 1.1);
      bell(ctx, out, 1318.51, at + 0.21, 0.06, 1.3);
      return;
    }
    const k = ANALYTICS_LEVEL;
    swell(ctx, out, at, 0.45, 0.06 * k, 300, 5200);
    [659.25, 830.61, 987.77, 1244.51, 1479.98].forEach((f, i) => bell(ctx, out, f, at + 0.2 + i * 0.07, 0.075 * k, 1.5));
    pad(ctx, out, E_MAJOR_9, at + 0.3, 0.03 * k, 2.2);
    bell(ctx, out, 1975.53, at + 0.62, 0.03 * k, 1.4);
  });
}

/** A small glass tick as an Analysis card lands; each step of a wave goes a note higher. */
export function playCardChime(step: number): void {
  const freq = CARD_STEPS[Math.abs(Math.trunc(step)) % CARD_STEPS.length] ?? CARD_STEPS[0];
  play((ctx, out, at) => bell(ctx, out, freq, at, 0.035 * ANALYTICS_LEVEL, 0.7));
}
