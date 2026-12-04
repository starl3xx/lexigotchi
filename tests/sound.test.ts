// @vitest-environment jsdom
/**
 * The sound module (src/lib/sound.ts, decisions.md #49 part 4). What must hold:
 * - off by default, and OFF MEANS OFF: no sound file is fetched and no AudioContext is made;
 * - dark without its files: where the build has no sounds, nothing can turn it on;
 * - it never throws: a browser with no sound to give is silence.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";

type Sound = typeof import("@/lib/sound");

class FakeSource {
  buffer: unknown = null;
  playbackRate = { value: 1 };
  connect = vi.fn((node: unknown) => node);
  start = vi.fn();
}
class FakeContext {
  static made = 0;
  static last: FakeContext | null = null;
  static sources: FakeSource[] = [];
  state: "running" | "suspended" | "interrupted" | "closed" = "suspended";
  destination = {};
  constructor() {
    FakeContext.made++;
    FakeContext.last = this;
  }
  resume = vi.fn(async () => void (this.state = "running"));
  suspend = vi.fn(async () => void (this.state = "suspended"));
  createBufferSource = () => {
    const s = new FakeSource();
    FakeContext.sources.push(s);
    return s;
  };
  createGain = () => ({ gain: { value: 1 }, connect: vi.fn((node: unknown) => node) });
  decodeAudioData = (_bytes: ArrayBuffer, done: (b: unknown) => void) => {
    done({ duration: 0.3 });
    return Promise.resolve({ duration: 0.3 });
  };
}

let fetched: string[];
async function load(ready: boolean): Promise<Sound> {
  vi.resetModules();
  if (ready) process.env.NEXT_PUBLIC_SOUND_READY = "1";
  else delete process.env.NEXT_PUBLIC_SOUND_READY;
  return import("@/lib/sound");
}
const settle = () => new Promise((r) => setTimeout(r, 0));

beforeEach(() => {
  window.localStorage.clear();
  FakeContext.made = 0;
  FakeContext.sources = [];
  fetched = [];
  vi.stubGlobal("AudioContext", FakeContext);
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      fetched.push(String(url));
      return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
    }),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.NEXT_PUBLIC_SOUND_READY;
  delete process.env.NEXT_PUBLIC_SOUND_BASE;
});

describe("off by default, and off means off", () => {
  it("is off for a player who chose nothing", async () => {
    const s = await load(true);
    expect(s.soundOn()).toBe(false);
  });

  it("with sound off, a cue makes no context and fetches no file", async () => {
    const s = await load(true);
    s.play("drop");
    s.play("hop", { rate: 1.2 });
    s.wakeSound();
    await settle();
    expect(FakeContext.made).toBe(0);
    expect(fetched).toEqual([]);
  });

  it("turning it off stops the cues", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    s.setSoundOn(false);
    const before = FakeContext.sources.length;
    s.play("drop");
    await settle();
    expect(FakeContext.sources.length).toBe(before);
    expect(s.soundOn()).toBe(false);
    expect(window.localStorage.getItem("lexi-sound")).toBe("off");
  });
});

describe("turned on", () => {
  it("is remembered, wakes the browser's sound from that tap, and fetches the eight mail cues ahead", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    expect(s.soundOn()).toBe(true);
    expect(window.localStorage.getItem("lexi-sound")).toBe("on");
    expect(FakeContext.made).toBe(1);
    expect(fetched.sort()).toEqual(s.BANK_CUES.mail.map((c) => s.cueUrl(c)).sort());
  });

  it("preloadBank fetches only that bank when sound is on, and does nothing while sound is off", async () => {
    const s = await load(true);
    s.preloadBank("roll");
    s.preloadBank("ascend");
    s.preloadBank("word");
    await settle();
    expect(FakeContext.made).toBe(0);
    expect(fetched).toEqual([]);

    s.setSoundOn(true);
    await settle();
    fetched.length = 0;

    s.preloadBank("roll");
    await settle();
    expect(fetched.sort()).toEqual(["/sfx/roll/miss.mp3", "/sfx/roll/start.mp3", "/sfx/roll/win.mp3"]);

    fetched.length = 0;
    s.preloadBank("ascend");
    await settle();
    expect(fetched.sort()).toEqual([
      "/sfx/ascend/gilded.mp3",
      "/sfx/ascend/holo.mp3",
      "/sfx/ascend/miss.mp3",
      "/sfx/ascend/try.mp3",
    ]);

    fetched.length = 0;
    s.preloadBank("word");
    await settle();
    expect(fetched.sort()).toEqual(["/sfx/word/claim.mp3", "/sfx/word/place.mp3", "/sfx/word/wake.mp3"]);
  });

  it("NEXT_PUBLIC_SOUND_BASE serves the bank tree directly and normalizes a legacy /mail suffix", async () => {
    process.env.NEXT_PUBLIC_SOUND_BASE = "https://cdn.example.com/audio/";
    const s = await load(true);
    expect(s.cueUrl("drop")).toBe("https://cdn.example.com/audio/mail/drop.mp3");
    expect(s.cueUrl("roll_miss")).toBe("https://cdn.example.com/audio/roll/miss.mp3");
    expect(s.cueUrl("ascend_miss")).toBe("https://cdn.example.com/audio/ascend/miss.mp3");
    expect(s.cueUrl("word_claim")).toBe("https://cdn.example.com/audio/word/claim.mp3");

    process.env.NEXT_PUBLIC_SOUND_BASE = "https://cdn.example.com/sfx/mail/";
    const legacy = await load(true);
    expect(legacy.cueUrl("drop")).toBe("https://cdn.example.com/sfx/mail/drop.mp3");
    expect(legacy.cueUrl("roll_start")).toBe("https://cdn.example.com/sfx/roll/start.mp3");
  });

  it("a later page finds it on, and still makes nothing until a tap or a cue", async () => {
    window.localStorage.setItem("lexi-sound", "on");
    const s = await load(true);
    expect(s.soundOn()).toBe(true);
    expect(FakeContext.made).toBe(0);
    expect(fetched).toEqual([]);
    s.wakeSound(); // the first tap
    await settle();
    expect(FakeContext.made).toBe(1);
    expect(fetched).toHaveLength(8);
  });

  it("plays a cue at its pitch, and each file is fetched once", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    s.play("hop", { rate: 1.14 });
    s.play("hop", { rate: 1.21 });
    await settle();
    expect(FakeContext.sources.map((x) => x.playbackRate.value)).toEqual([1.14, 1.21]);
    expect(FakeContext.sources.every((x) => x.start.mock.calls.length === 1)).toBe(true);
    expect(fetched.filter((u) => u.endsWith("/hop.mp3"))).toHaveLength(1);
  });

  it("tells whoever listens", async () => {
    const s = await load(true);
    const heard = vi.fn();
    const stop = s.subscribeSound(heard);
    s.setSoundOn(true);
    s.setSoundOn(false);
    expect(heard).toHaveBeenCalledTimes(2);
    stop();
    s.setSoundOn(true);
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it("plays nothing in a hidden tab", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    s.play("drop");
    await settle();
    expect(FakeContext.sources).toHaveLength(0);
    hidden.mockRestore();
  });
});

describe("dark without its files", () => {
  it("nothing can turn it on in a build with no sounds", async () => {
    const s = await load(false);
    expect(s.SOUND_READY).toBe(false);
    s.setSoundOn(true);
    s.play("drop");
    await settle();
    expect(s.soundOn()).toBe(false);
    expect(FakeContext.made).toBe(0);
    expect(fetched).toEqual([]);
  });

  it("a stored “on” from a build that had sounds does nothing in one that has none", async () => {
    window.localStorage.setItem("lexi-sound", "on");
    const s = await load(false);
    expect(s.soundOn()).toBe(false);
  });
});

describe("it rests, except while something on screen is still going to play", () => {
  afterEach(() => vi.useRealTimers());
  const state = () => FakeContext.last?.state;

  it("rests a moment after the last cue, and a tap wakes it", async () => {
    vi.useFakeTimers();
    const s = await load(true);
    s.setSoundOn(true);
    await vi.advanceTimersByTimeAsync(50);
    expect(state()).toBe("running");
    await vi.advanceTimersByTimeAsync(10_000);
    expect(state()).toBe("suspended");
    s.wakeSound();
    await vi.advanceTimersByTimeAsync(50);
    expect(state()).toBe("running");
  });

  // Bugbot on #287: WebKit calls it "interrupted" when the tab or app went to the background.
  it("wakes a context the browser interrupted, at the next tap and at the next cue", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    const ac = FakeContext.last!;
    ac.state = "interrupted";
    ac.resume.mockClear();
    s.wakeSound(); // the player comes back and taps
    await settle();
    expect(ac.resume).toHaveBeenCalledTimes(1);
    expect(ac.state).toBe("running");
    ac.state = "interrupted";
    ac.resume.mockClear();
    s.play("stamp"); // or a cue lands first
    await settle();
    expect(ac.resume).toHaveBeenCalledTimes(1);
  });

  it("leaves a running context alone, and never tries to wake a closed one", async () => {
    const s = await load(true);
    s.setSoundOn(true);
    await settle();
    const ac = FakeContext.last!;
    ac.resume.mockClear();
    s.wakeSound();
    s.play("drop");
    await settle();
    expect(ac.resume).not.toHaveBeenCalled();
    ac.state = "closed";
    s.wakeSound();
    await settle();
    expect(ac.resume).not.toHaveBeenCalled();
  });

  it("stays awake while an envelope is on screen: its stamp lands when the chain says so, not at a tap", async () => {
    vi.useFakeTimers();
    const s = await load(true);
    s.setSoundOn(true);
    const release = s.holdSound();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(state()).toBe("running");
    // the envelope goes: it rests as usual
    release();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(state()).toBe("suspended");
  });

  it("two holds need two releases, and a release counts once", async () => {
    vi.useFakeTimers();
    const s = await load(true);
    s.setSoundOn(true);
    const a = s.holdSound();
    const b = s.holdSound();
    a();
    a(); // a second call of the same release does nothing
    await vi.advanceTimersByTimeAsync(30_000);
    expect(state()).toBe("running");
    b();
    await vi.advanceTimersByTimeAsync(5_000);
    expect(state()).toBe("suspended");
  });

  it("a hold makes nothing while sound is off", async () => {
    const s = await load(true);
    const release = s.holdSound();
    await settle();
    expect(FakeContext.made).toBe(0);
    release();
  });

  // Bugbot on #575: an uncached cue (like word_claim after g.busy clears) must keep the context
  // awake while fetching, and keep it running for the full clip duration before resting.
  it("stays awake while a slow uncached cue fetches, then waits for the full clip before resting", async () => {
    vi.useFakeTimers();
    let resolveFetch!: (res: { ok: boolean; arrayBuffer: () => Promise<ArrayBuffer> }) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn((url: string) => {
        fetched.push(String(url));
        if (String(url).endsWith("/word/claim.mp3")) {
          return new Promise((r) => {
            resolveFetch = r;
          });
        }
        return Promise.resolve({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
      }),
    );
    const s = await load(true);
    s.setSoundOn(true);
    const releaseBusy = s.holdSound();
    await vi.advanceTimersByTimeAsync(50);
    FakeContext.last!.decodeAudioData = (_bytes: ArrayBuffer, done: (b: unknown) => void) => {
      done({ duration: 2.5 });
      return Promise.resolve({ duration: 2.5 });
    };
    // Claim sheet opens and starts word_claim right as busy releases its hold
    s.play("word_claim");
    releaseBusy();
    // Even if fetch takes 4 seconds (past REST_AFTER_MS), the context stays running
    await vi.advanceTimersByTimeAsync(4_000);
    expect(state()).toBe("running");
    // Now the fetch completes and playback starts on a running context
    resolveFetch({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) });
    await vi.advanceTimersByTimeAsync(50);
    expect(FakeContext.sources).toHaveLength(1);
    expect(state()).toBe("running");
    // Still running during the 2.5 s clip (not cut off at 1.5 s REST_AFTER_MS)
    await vi.advanceTimersByTimeAsync(2_000);
    expect(state()).toBe("running");
    // Rests cleanly after clip (2.5 s) + REST_AFTER_MS (1.5 s)
    await vi.advanceTimersByTimeAsync(2_500);
    expect(state()).toBe("suspended");
  });
});

describe("it never throws", () => {
  it("a browser with no AudioContext is silence", async () => {
    vi.stubGlobal("AudioContext", undefined);
    const s = await load(true);
    expect(() => {
      s.setSoundOn(true);
      s.play("drop");
      s.wakeSound();
    }).not.toThrow();
    await settle();
    expect(fetched).toEqual([]);
  });

  it("a file that won't load is silence, and the game plays on", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    const s = await load(true);
    s.setSoundOn(true);
    expect(() => s.play("drop")).not.toThrow();
    await settle();
    expect(FakeContext.sources).toHaveLength(0);
  });

  it("a file that failed is fetched again after a while: one bad moment doesn't silence the cue for the page's life", async () => {
    let down = true;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        fetched.push(String(url));
        if (down) throw new Error("offline");
        return { ok: true, arrayBuffer: async () => new ArrayBuffer(8) };
      }),
    );
    const s = await load(true);
    s.setSoundOn(true); // fetches all eight, and every one fails
    await settle();
    await settle();
    s.play("drop");
    await settle();
    expect(FakeContext.sources).toHaveLength(0);
    // not at once: with a wrong address, every tap would otherwise fetch all eight again
    const asked = fetched.length;
    s.wakeSound();
    s.play("drop");
    await settle();
    expect(fetched.length).toBe(asked);
    // after a while it is asked for again, and this time it loads
    down = false;
    const later = vi.spyOn(Date, "now").mockReturnValue(Date.now() + s.RETRY_AFTER_MS + 1);
    s.play("drop");
    await settle();
    await settle();
    later.mockRestore();
    expect(FakeContext.sources).toHaveLength(1);
    // and a file that loaded is not fetched again
    const before = fetched.filter((u) => u.endsWith("/drop.mp3")).length;
    s.play("drop");
    await settle();
    expect(fetched.filter((u) => u.endsWith("/drop.mp3")).length).toBe(before);
  });

  it("a storage that refuses keeps the default, off", async () => {
    const get = vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("denied");
    });
    const s = await load(true);
    expect(s.soundOn()).toBe(false);
    get.mockRestore();
  });
});
