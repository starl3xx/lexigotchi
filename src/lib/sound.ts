/**
 * The game's sounds (decisions.md #49, part 4): four lazy-loaded banks (mail, roll, ascend, word).
 *
 * - **Off until the player turns it on** (starl3xx, 2026-11-26: "sound off by default"), kept per
 *   browser. And off means off: with sound off no sound file is fetched and no AudioContext is made.
 * - **Bank-scoped preloading.** Turning sound on (or tapping while on) preloads the mail bank; the
 *   roll, ascend, and word banks load lazily when their sheet, screen, or wake starts (`preloadBank`).
 * - **Dark without its files.** `SOUND_READY` is worked out at build time (next.config.mjs): the
 *   files are in the build, or `NEXT_PUBLIC_SOUND_BASE` names where they are served from. Without
 *   them no switch is offered and nothing here does anything.
 * - **It never throws and never waits.** A browser with no sound to give, a file that won't load, a
 *   context the browser keeps locked: each is silence, and the game plays on.
 * - **A browser plays only after a tap.** `wakeSound` is called from a pointer or key event while
 *   sound is on (`useSoundGestures`); cues themselves fire later, from timers and chain events.
 * - **It rests.** A running context can cost a little at idle, so it is suspended shortly after
 *   the last cue ends, and woken by the next tap or cue.
 */

export type SoundBank = "mail" | "roll" | "ascend" | "word";

export type MailCue = "drop" | "stamp" | "postmark" | "rustle" | "tear" | "hop" | "rare" | "sweep";
export type RollCue = "roll_start" | "roll_win" | "roll_miss";
export type AscendCue = "ascend_try" | "ascend_gilded" | "ascend_holo" | "ascend_miss";
export type WordCue = "tile_place" | "word_claim" | "wake";
export type Cue = MailCue | RollCue | AscendCue | WordCue;

export const CUE_PATHS: Readonly<Record<Cue, `${SoundBank}/${string}`>> = {
  drop: "mail/drop",
  stamp: "mail/stamp",
  postmark: "mail/postmark",
  rustle: "mail/rustle",
  tear: "mail/tear",
  hop: "mail/hop",
  rare: "mail/rare",
  sweep: "mail/sweep",
  roll_start: "roll/start",
  roll_win: "roll/win",
  roll_miss: "roll/miss",
  ascend_try: "ascend/try",
  ascend_gilded: "ascend/gilded",
  ascend_holo: "ascend/holo",
  ascend_miss: "ascend/miss",
  tile_place: "word/place",
  word_claim: "word/claim",
  wake: "word/wake",
};

export const BANK_CUES: Readonly<Record<SoundBank, readonly Cue[]>> = {
  mail: ["drop", "stamp", "postmark", "rustle", "tear", "hop", "rare", "sweep"],
  roll: ["roll_start", "roll_win", "roll_miss"],
  ascend: ["ascend_try", "ascend_gilded", "ascend_holo", "ascend_miss"],
  word: ["tile_place", "word_claim", "wake"],
};

export const BANKS: readonly SoundBank[] = ["mail", "roll", "ascend", "word"];
export const CUES: readonly Cue[] = [...BANK_CUES.mail, ...BANK_CUES.roll, ...BANK_CUES.ascend, ...BANK_CUES.word];

/** Are there sounds to play in this build? */
export const SOUND_READY = process.env.NEXT_PUBLIC_SOUND_READY === "1";
/** Root URL hosting the bank directories (`mail/`, `roll/`, `ascend/`, `word/`); defaults to `/sfx`. Legacy `/mail` suffix is normalized to its parent. */
const ROOT = (process.env.NEXT_PUBLIC_SOUND_BASE || "/sfx").replace(/\/+$/, "").replace(/\/mail$/, "");
/** The file a cue plays. */
export const cueUrl = (cue: Cue): string => `${ROOT}/${CUE_PATHS[cue]}.mp3`;

const KEY = "lexi-sound";
/** How long after the last cue ends the context is put to rest. */
const REST_AFTER_MS = 1500;

let on = false;
let known = false; // has the stored choice been read?
const subs = new Set<() => void>();

function stored(): boolean {
  if (!known && typeof window !== "undefined") {
    known = true;
    try {
      on = SOUND_READY && window.localStorage.getItem(KEY) === "on";
    } catch {
      on = false; // a browser that won't say keeps the default: off
    }
  }
  return on;
}

/** Is sound on in this browser? Always false on the server and where there are no sounds. */
export const soundOn = (): boolean => stored();
export function subscribeSound(f: () => void): () => void {
  subs.add(f);
  return () => void subs.delete(f);
}

let ctx: AudioContext | null = null;
const buffers = new Map<Cue, Promise<AudioBuffer | null>>();
/** When a cue's file last failed to load. */
const failedAt = new Map<Cue, number>();
/** How long a file that failed to load is left alone before it is asked for again. */
export const RETRY_AFTER_MS = 30_000;
let rest: ReturnType<typeof setTimeout> | undefined;

/** The context, made on first need, and only while sound is on. */
function context(): AudioContext | null {
  if (!stored()) return null;
  try {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx ??= new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

function buffer(cue: Cue, ac: AudioContext): Promise<AudioBuffer | null> {
  let got = buffers.get(cue);
  // A file that just failed is left alone for a while: see below.
  if (!got && Date.now() - (failedAt.get(cue) ?? -Infinity) < RETRY_AFTER_MS) return Promise.resolve(null);
  if (!got) {
    got = (async () => {
      try {
        const res = await fetch(cueUrl(cue));
        if (!res.ok) return null;
        const bytes = await res.arrayBuffer();
        // the callback form: older WebKit has no promise from decodeAudioData
        return await new Promise<AudioBuffer | null>((done) => {
          try {
            const p = ac.decodeAudioData(bytes, done, () => done(null));
            if (p && typeof p.catch === "function") p.catch(() => done(null));
          } catch {
            done(null);
          }
        });
      } catch {
        return null;
      }
    })();
    buffers.set(cue, got);
    // A file that didn't load is not kept as "no sound" for the life of the page: one bad moment
    // on the network at the first tap would silence that cue until a reload. It is asked for
    // again, but not at once: with a wrong base URL, or a storage that refuses this site, every
    // tap would otherwise fetch all eight files again.
    const mine = got;
    void got.then((buf) => {
      if (buf || buffers.get(cue) !== mine) return;
      buffers.delete(cue);
      failedAt.set(cue, Date.now());
    });
  }
  return got;
}

/** How many things are on screen that will make a sound without a tap (an envelope on its way). */
let held = 0;

/**
 * Wake a context that isn't running, whatever its state is called. "suspended" is the one the
 * standard names; WebKit also has "interrupted", for a tab or app that was put in the background
 * (a phone call, the app switcher), and a context left there plays nothing until it is resumed
 * (Bugbot on #287). A closed one can't be woken.
 */
function rouse(ac: AudioContext): void {
  const state: string = ac.state;
  if (state !== "running" && state !== "closed") void ac.resume().catch(() => {});
}

function restSoon(afterMs: number) {
  if (rest) clearTimeout(rest);
  rest = setTimeout(() => {
    if (held > 0) return; // something on screen is still going to play: stay awake for it
    if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
  }, afterMs + REST_AFTER_MS);
}

/**
 * Keep the sound awake while something on screen plays cues by itself: an envelope's stamp and
 * postmark land when the CHAIN says so, seconds or a minute after the tap that bought it, and a
 * browser (an iPhone's above all) may refuse to wake a rested context without a tap. Call the
 * function it returns when that thing is gone; the context then rests as usual.
 */
export function holdSound(): () => void {
  held++;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    held = Math.max(0, held - 1);
    if (held === 0) restSoon(0);
  };
}

/**
 * Call from a tap or a key press while sound is on: it is what lets the browser play, and it
 * fetches the mail cues ahead so the first one isn't late. Does nothing while sound is off.
 */
export function wakeSound(): void {
  const ac = context();
  if (!ac) return;
  rouse(ac);
  for (const cue of BANK_CUES.mail) void buffer(cue, ac);
  restSoon(4000);
}

/**
 * Fetch and decode one sound bank ahead of time (when its sheet or screen opens). Does nothing
 * while sound is off: off still means zero fetches and zero AudioContext.
 */
export function preloadBank(bank: SoundBank): void {
  const ac = context();
  if (!ac) return;
  for (const cue of BANK_CUES[bank]) void buffer(cue, ac);
}

/** Turn sound on or off, and remember it. Call it from the tap itself: turning on wakes the browser's sound. */
export function setSoundOn(next: boolean): void {
  known = true;
  on = SOUND_READY && next;
  try {
    window.localStorage.setItem(KEY, on ? "on" : "off");
  } catch {
    /* not remembered: it holds for this page */
  }
  if (on) wakeSound();
  else if (ctx && ctx.state === "running") void ctx.suspend().catch(() => {});
  subs.forEach((f) => f());
}

/**
 * Play a cue, if sound is on. `rate` raises the pitch (a letter's hop climbs along a pack); `gain`
 * is its level, 0 to 1. Nothing plays in a hidden tab.
 */
export function play(cue: Cue, o: { rate?: number; gain?: number } = {}): void {
  if (!stored() || (typeof document !== "undefined" && document.hidden)) return;
  const ac = context();
  if (!ac) return;
  rouse(ac);
  const rate = o.rate ?? 1;
  // Keep the context awake while an uncached cue fetches/decodes so a prior hold releasing (e.g.
  // `useHoldWhileBusy` clearing when `CelebrateSheet` opens) cannot suspend `ac` before `start()`.
  const release = holdSound();
  void buffer(cue, ac).then(
    (buf) => {
      let playMs = 0;
      if (buf && on) {
        try {
          rouse(ac);
          const src = ac.createBufferSource();
          src.buffer = buf;
          src.playbackRate.value = rate;
          const vol = ac.createGain();
          vol.gain.value = o.gain ?? 0.9;
          src.connect(vol).connect(ac.destination);
          src.start();
          playMs = (buf.duration / rate) * 1000;
        } catch {
          /* silence */
        }
      }
      release();
      // Schedule post-playback rest AFTER releasing so a long clip isn't cut short by `restSoon(0)`.
      if (playMs > 0) restSoon(playMs);
    },
    () => release(),
  );
}

/** For tests: forget everything, as a fresh page would. */
export function resetSoundForTests(): void {
  on = false;
  known = false;
  ctx = null;
  held = 0;
  buffers.clear();
  failedAt.clear();
  if (rest) clearTimeout(rest);
  subs.clear();
}
