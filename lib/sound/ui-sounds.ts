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
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 3);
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

/** Airy filtered noise that rises in pitch: the "whoosh" under a transition. */
function swell(ctx: AudioContext, out: AudioNode, at: number, length: number, gain: number, from = 300, to = 5600) {
  const rate = ctx.sampleRate;
  const buffer = ctx.createBuffer(1, Math.floor(rate * (length + 0.4)), rate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const src = ctx.createBufferSource();
  src.buffer = buffer;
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
const COACH_BELLS = [659.25, 830.61, 987.77, 1244.51] as const;
const CARD_STEPS = [1318.51, 1479.98, 1661.22, 1975.53, 2217.46] as const;

/** The four coach lights land: one rising bell each. */
export function playArrivalLand(gap = 0.065): void {
  play((ctx, out, now) => COACH_BELLS.forEach((f, i) => bell(ctx, out, f, now + i * gap, 0.11, 1.8)));
}

/** The portal opens onto home: a rising swell into a warm chord. */
export function playArrivalOpen(): void {
  play((ctx, out, now) => {
    swell(ctx, out, now, 0.62, 0.08, 300, 6000);
    pad(ctx, out, E_MAJOR_9, now + 0.6, 0.045, 3);
    bell(ctx, out, 1975.53, now + 0.72, 0.045, 1.6);
  });
}

const lastPage = new Map<PageSound, number>();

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
    swell(ctx, out, at, 0.45, 0.06, 300, 5200);
    [659.25, 830.61, 987.77, 1244.51, 1479.98].forEach((f, i) => bell(ctx, out, f, at + 0.2 + i * 0.07, 0.075, 1.5));
    pad(ctx, out, E_MAJOR_9, at + 0.3, 0.03, 2.2);
    bell(ctx, out, 1975.53, at + 0.62, 0.03, 1.4);
  });
}

/** A small glass tick as a card lands; each step of a wave goes a note higher. */
export function playCardChime(step: number): void {
  const freq = CARD_STEPS[Math.abs(Math.trunc(step)) % CARD_STEPS.length] ?? CARD_STEPS[0];
  play((ctx, out, at) => bell(ctx, out, freq, at, 0.035, 0.7));
}
