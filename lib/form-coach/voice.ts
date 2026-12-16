import { loadNativeVoice, type NativeVoice } from "@/lib/native/speak";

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
  const findVoice = () => speech?.getVoices().find((voice) => voice.lang.toLowerCase().startsWith(base)) ?? null;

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

  function say(text: string, urgent: boolean): boolean {
    if (native) {
      native.say(text, urgent);
      return true;
    }
    const voice = findVoice();
    if (!speech || !voice) return false;
    if (urgent) speech.cancel();
    else if (speech.speaking) return true;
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
    correction(text: string) {
      if (muted || say(text, true)) return;
      tone(330, 250);
      setTimeout(() => tone(330, 250), 320);
    },
    status(text: string) {
      if (!muted && !say(text, true)) tone(660, 300);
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
