/**
 * Android's WebView has no speech of its own, so the app brings a small plugin
 * (SpeakPlugin.java). iPhones and browsers speak without it. An older store
 * build does not have the plugin: then this returns null and never an error.
 */
interface SpeakPlugin {
  /** True when the phone has a voice for this language. */
  prepare(options: { lang: string }): Promise<{ value: boolean }>;
  /** An urgent line interrupts the running one; any other is dropped while the phone speaks. */
  speak(options: { text: string; urgent: boolean }): Promise<void>;
  stop(): Promise<void>;
}

export type NativeVoice = { say(text: string, urgent: boolean): void; stop(): void };

export async function loadNativeVoice(lang: string): Promise<NativeVoice | null> {
  try {
    const { Capacitor, registerPlugin } = await import("@capacitor/core");
    if (!Capacitor.isPluginAvailable("Speak")) return null;
    const plugin = registerPlugin<SpeakPlugin>("Speak");
    const { value } = await plugin.prepare({ lang: lang === "no" ? "nb-NO" : lang });
    if (!value) return null;
    return {
      say: (text, urgent) => void plugin.speak({ text, urgent }).catch(() => undefined),
      stop: () => void plugin.stop().catch(() => undefined),
    };
  } catch {
    return null;
  }
}
