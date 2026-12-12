import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

/** Just enough of Web Audio to count what the sounds schedule. */
class FakeParam {
  value = 0;
  setValueAtTime() {}
  linearRampToValueAtTime() {}
  exponentialRampToValueAtTime() {}
}
class FakeNode {
  connect<T>(next: T): T {
    return next;
  }
}
class FakeSource extends FakeNode {
  frequency = new FakeParam();
  detune = new FakeParam();
  type = "sine";
  buffer: unknown = null;
  start() {
    FakeAudioContext.started += 1;
  }
  stop() {}
}
class FakeAudioContext {
  static started = 0;
  static instances = 0;
  static startsRunning = true;
  state: AudioContextState;
  currentTime = 0;
  sampleRate = 8000;
  destination = new FakeNode();
  constructor() {
    FakeAudioContext.instances += 1;
    this.state = FakeAudioContext.startsRunning ? "running" : "suspended";
  }
  resume() {
    return new Promise<void>(() => undefined); // a browser that never lets it start
  }
  createGain() {
    return Object.assign(new FakeNode(), { gain: new FakeParam() });
  }
  createOscillator() {
    return new FakeSource();
  }
  createBufferSource() {
    return new FakeSource();
  }
  createBiquadFilter() {
    return Object.assign(new FakeNode(), { type: "", Q: new FakeParam(), frequency: new FakeParam() });
  }
  createConvolver() {
    return Object.assign(new FakeNode(), { buffer: null });
  }
  createBuffer(channels: number, length: number) {
    const data = Array.from({ length: channels }, () => new Float32Array(length));
    return { getChannelData: (ch: number) => data[ch] };
  }
}

const store = new Map<string, string>();
const session = new Map<string, string>();

function install(running = true) {
  FakeAudioContext.started = 0;
  FakeAudioContext.instances = 0;
  FakeAudioContext.startsRunning = running;
  store.clear();
  session.clear();
  vi.stubGlobal("window", {
    sessionStorage: {
      getItem: (k: string) => session.get(k) ?? null,
      setItem: (k: string, v: string) => void session.set(k, v),
    },
    AudioContext: FakeAudioContext,
    localStorage: {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    },
  });
  vi.stubGlobal("document", { hidden: false });
}

describe("ui sounds", () => {
  beforeEach(() => {
    vi.resetModules();
    install();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("follows the sound-effects setting, on by default", async () => {
    const { sfxEnabled } = await import("@/lib/sound/ui-sounds");
    expect(sfxEnabled()).toBe(true);
    store.set("kaify-sfx-enabled", "false");
    expect(sfxEnabled()).toBe(false);
  });

  it("knows when sound may start without a tap", async () => {
    const { canPlaySoundNow } = await import("@/lib/sound/ui-sounds");
    expect(await canPlaySoundNow()).toBe(true);
  });

  it("falls back to a tap when the browser keeps audio suspended", async () => {
    install(false);
    const { canPlaySoundNow } = await import("@/lib/sound/ui-sounds");
    expect(await canPlaySoundNow(10)).toBe(false);
  });

  it("plays the opening, page and card sounds on one shared context", async () => {
    const s = await import("@/lib/sound/ui-sounds");
    s.playArrivalLand();
    const afterLand = FakeAudioContext.started;
    expect(afterLand).toBe(16); // four lights, two FM pings each (carrier and modulator)
    s.playArrivalOpen();
    s.playPageSound("analytics");
    s.playPageSound("messages");
    s.playCardChime(7);
    expect(FakeAudioContext.started).toBeGreaterThan(afterLand + 30);
    expect(FakeAudioContext.instances).toBe(1);
  });

  it("places the lock-on pings left and right where the device can pan", async () => {
    const pans: number[] = [];
    Object.assign(FakeAudioContext.prototype, {
      createStereoPanner() {
        const pan = new FakeParam();
        return Object.assign(new FakeNode(), {
          pan: new Proxy(pan, {
            set(target, key, value) {
              if (key === "value") pans.push(value as number);
              return Reflect.set(target, key, value);
            },
          }),
        });
      },
    });
    try {
      const s = await import("@/lib/sound/ui-sounds");
      s.playArrivalLand();
      expect(pans).toEqual([-0.6, 0.6, -0.6, 0.6]);
    } finally {
      Reflect.deleteProperty(FakeAudioContext.prototype, "createStereoPanner");
    }
  });

  it("claims a page's first visit since launch only once", async () => {
    const s = await import("@/lib/sound/ui-sounds");
    expect(s.claimFirstVisit("analytics")).toBe(true);
    expect(s.claimFirstVisit("analytics")).toBe(false);
    expect(s.claimFirstVisit("messages")).toBe(true);
    session.clear(); // a fresh launch
    expect(s.claimFirstVisit("analytics")).toBe(true);
  });

  it("plays a page sound once even if the page mounts twice", async () => {
    const s = await import("@/lib/sound/ui-sounds");
    s.playPageSound("messages");
    const once = FakeAudioContext.started;
    s.playPageSound("messages");
    expect(FakeAudioContext.started).toBe(once);
  });

  it("stays silent when sound effects are off or the app is hidden", async () => {
    const s = await import("@/lib/sound/ui-sounds");
    store.set("kaify-sfx-enabled", "false");
    s.playArrivalOpen();
    store.delete("kaify-sfx-enabled");
    vi.stubGlobal("document", { hidden: true });
    s.playCardChime(0);
    expect(FakeAudioContext.started).toBe(0);
  });
});
