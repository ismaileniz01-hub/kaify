import { loadNativeVoice, type NativeVoice } from "@/lib/native/speak";

const GOOD_VOICE = /enhanced|premium|natural|neural|siri/i;
/** Voices of some languages go by another code. */
const OTHER_NAMES: Record<string, string[]> = { no: ["nb", "nn"], he: ["iw"], id: ["in"], ms: ["id", "in"] };

/**
 * The phone stands a few metres away, so counts and corrections are spoken.
 * Where the device has no voice for the language, short tones are used instead.
 */
export function createVoice(lang: string) {
  let audio: AudioContext | null = null;
  let muted = false;
  let closed = false;
  let native: NativeVoice | null = null;
  void loadNativeVoice(lang).then((found) => {
    if (!closed) native = found;
  });
  const speech = typeof window !== "undefined" && "speechSynthesis" in window ? window.speechSynthesis : null;
  const base = lang.split("-")[0].toLowerCase();
  const names = [base, ...(OTHER_NAMES[base] ?? [])];
  const findVoice = () => {
    const fitting = speech?.getVoices().filter((voice) => names.includes(voice.lang.toLowerCase().split(/[-_]/)[0])) ?? [];
    // Systems list several voices; the better ones say so in their name. One on the phone works without a network.
    // The exact region comes first: a Cantonese voice (zh-HK) would misread zh-CN.
    const worth = (voice: SpeechSynthesisVoice) =>
      (voice.lang.toLowerCase().replace("_", "-") === lang.toLowerCase() ? 4 : 0) +
      (GOOD_VOICE.test(voice.name) ? 2 : 0) +
      (voice.localService ? 1 : 0);
    return fitting.sort((a, b) => worth(b) - worth(a))[0] ?? null;
  };

  function tone(frequency: number, ms: number) {
    if (!audio || audio.state !== "running") return;
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const end = audio.currentTime + ms / 1000;
    oscillator.frequency.value = frequency;
    volume.gain.setValueAtTime(0.25, audio.currentTime);
    volume.gain.exponentialRampToValueAtTime(0.001, end);
    oscillator.connect(volume).connect(audio.destination);
    oscillator.start();
    oscillator.stop(end);
  }

  /** `wait` puts the line after the one that is being spoken instead of dropping it. */
  function say(text: string, urgent: boolean, wait = false): boolean {
    if (native) {
      native.say(text, urgent);
      return true;
    }
    const voice = findVoice();
    if (!speech || !voice) return false;
    if (urgent) speech.cancel();
    else if (speech.speaking && !wait) return true;
    const line = new SpeechSynthesisUtterance(text);
    line.voice = voice;
    line.lang = voice.lang;
    speech.speak(line);
    return true;
  }

  return {
    /** Must be called from a tap: browsers keep sound off until then. */
    unlock() {
      try {
        audio ??= new AudioContext();
        void audio.resume();
        speech?.getVoices();
      } catch {
        audio = null;
      }
    },
    rep(count: number) {
      if (!muted && !say(String(count), false)) tone(880, 120);
    },
    /** Without a voice one low tone means "a small thing", two mean "careful". */
    correction(text: string, isFirm: boolean) {
      if (muted || say(text, true)) return;
      tone(330, 250);
      if (isFirm) setTimeout(() => tone(330, 250), 320);
    },
    status(text: string) {
      if (!muted && !say(text, true)) tone(660, 300);
    },
    /** Encouragement: never interrupts anything, and stays silent where there is no voice. */
    talk(text: string) {
      if (!muted) say(text, false, true);
    },
    mute(value: boolean) {
      muted = value;
      if (!value) return;
      speech?.cancel();
      native?.stop();
    },
    close() {
      closed = true;
      speech?.cancel();
      native?.stop();
      void audio?.close().catch(() => undefined);
      audio = null;
    },
  };
}

export type Voice = ReturnType<typeof createVoice>;
