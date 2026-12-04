"use client";
/**
 * Sound, for components (lib/sound holds the rules: off by default, dark without its files,
 * bank-scoped preloading).
 */
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  SOUND_READY,
  holdSound,
  play,
  preloadBank,
  setSoundOn,
  soundOn,
  subscribeSound,
  wakeSound,
  type SoundBank,
} from "@/lib/sound";
import { cuesForStep, type MailView } from "./mail/mailCues";
import { cuesForRollStep, type RollView } from "./rollCues";
import { cuesForAscendStep, type AscendView } from "./ascendCues";
import { cuesForPlaceStep, cuesForWakeStep, type PlaceView, type WakeCueView } from "./wordCues";
import { useWakeRun } from "./wake/wakeRun";

/** Is sound on, and the switch. `ready` false: this build has no sounds, and nothing is offered. */
export function useSound(): { ready: boolean; on: boolean; set: (on: boolean) => void } {
  const on = useSyncExternalStore(subscribeSound, soundOn, () => false);
  return { ready: SOUND_READY, on, set: setSoundOn };
}

/**
 * Preload a sound bank while sound is on (no-op while off). Called by sheets and screens that use
 * non-mail banks so cues are decoded before the action lands.
 */
export function usePreloadBank(bank: SoundBank): void {
  const { on } = useSound();
  useEffect(() => {
    if (on) preloadBank(bank);
  }, [bank, on]);
}

/**
 * While sound is on, every tap and key press wakes the browser's sound: a browser plays only after
 * one, and the cues themselves fire later, from timers and from the chain. So does coming back to
 * the page. Mounted once, in GameApp.
 */
export function useSoundGestures(): void {
  const { on } = useSound();
  useEffect(() => {
    if (!on) return;
    const wake = () => wakeSound();
    // Coming back to the page too: an iPhone interrupts the sound when the app goes to the
    // background. A browser may still want a tap first; the tap listeners above then do it.
    const back = () => {
      if (!document.hidden) wakeSound();
    };
    window.addEventListener("pointerdown", wake, { passive: true });
    window.addEventListener("keydown", wake);
    document.addEventListener("visibilitychange", back);
    return () => {
      window.removeEventListener("pointerdown", wake);
      window.removeEventListener("keydown", wake);
      document.removeEventListener("visibilitychange", back);
    };
  }, [on]);
}

/**
 * Keep the AudioContext awake while an async onchain action (such as claiming a word) is in flight
 * so mobile Safari / WebKit does not suspend before the celebration sheet opens.
 */
export function useHoldWhileBusy(busy: boolean): void {
  useEffect(() => {
    if (!busy) return;
    return holdSound();
  }, [busy]);
}

/**
 * The envelope's sounds: each step of `view` plays its cues (mail/mailCues `cuesForStep`). A cue
 * waiting for its moment is dropped when the envelope goes (the sheet closed mid-way): no sound
 * outlives what made it.
 */
export function useMailCues(view: MailView): void {
  const prev = useRef<MailView | null>(null);
  // Is the envelope still there? A waiting cue asks at its moment, rather than being cancelled
  // when the component goes: React's development double mount "goes" and comes back at once, and a
  // cancelled cue (the stamp, a beat after the drop) was simply lost there.
  const here = useRef(false);
  const { phase, numbered, torn, fidget, out, rareOut, sweep } = view;
  useEffect(() => {
    const next: MailView = { phase, numbered, torn, fidget, out, rareOut, sweep };
    const cues = cuesForStep(prev.current, next);
    prev.current = next;
    if (!soundOn()) return;
    for (const c of cues) {
      if (c.delay === 0) play(c.cue, c);
      else window.setTimeout(() => here.current && play(c.cue, c), c.delay);
    }
  }, [phase, numbered, torn, fidget, out, rareOut, sweep]);
  useEffect(() => {
    here.current = true;
    // While the envelope is on screen its cues come by themselves, some when the chain says so:
    // the sound stays awake for them (lib/sound `holdSound`), and rests when the envelope goes.
    const release = holdSound();
    return () => {
      here.current = false;
      release();
    };
  }, []);
}

/**
 * Letter Roll / Raise sounds (`RollSheet`, `RollRoundSheet`, `WordRollRoundSheet`). Preloads the
 * roll bank, holds the AudioContext awake across chain waits, and plays step cues.
 */
export function useRollCues(view: RollView): void {
  usePreloadBank("roll");
  const prev = useRef<RollView | null>(null);
  const { rolling, outcome } = view;
  useEffect(() => {
    const next: RollView = { rolling, outcome };
    const cues = cuesForRollStep(prev.current, next);
    prev.current = next;
    if (!soundOn()) return;
    for (const c of cues) play(c.cue, c);
  }, [rolling, outcome]);
  useEffect(() => holdSound(), []);
}

/**
 * Word Ascension sounds (`AscendSheet`). Preloads the ascend bank, holds the AudioContext awake
 * across chain waits, and plays step cues (+4% pitch climb per Gilded stage; full choir for Holo).
 */
export function useAscendCues(view: AscendView): void {
  usePreloadBank("ascend");
  const prev = useRef<AscendView | null>(null);
  const { phase, level } = view;
  useEffect(() => {
    const next: AscendView = { phase, level };
    const cues = cuesForAscendStep(prev.current, next);
    prev.current = next;
    if (!soundOn()) return;
    for (const c of cues) play(c.cue, c);
  }, [phase, level]);
  useEffect(() => holdSound(), []);
}

/**
 * Spelling rack tile placement (`ClaimScreen`). Preloads the word bank and plays a wooden rack
 * snap climbing +5% per slot (1..5), silent on removals, clears, and Dictionary handoffs.
 */
export function usePlaceCues(view: PlaceView): void {
  usePreloadBank("word");
  const prev = useRef<PlaceView | null>(null);
  const { count, handoff } = view;
  useEffect(() => {
    const next: PlaceView = { count, handoff };
    const cues = cuesForPlaceStep(prev.current, next);
    prev.current = next;
    if (!soundOn()) return;
    for (const c of cues) play(c.cue, c);
  }, [count, handoff]);
}

/**
 * Word claim celebration (`CelebrateSheet` -> `ClaimedWord`). Plays once when a newly claimed word
 * appears (safe under StrictMode double-mount).
 */
export function useClaimCue(word: string): void {
  usePreloadBank("word");
  const playedFor = useRef<string | null>(null);
  useEffect(() => {
    if (playedFor.current === word) return;
    playedFor.current = word;
    if (soundOn()) play("word_claim");
  }, [word]);
  useEffect(() => holdSound(), []);
}

/**
 * Daily wake ritual across all Wake surfaces (`TodayStage`, `BagScreen`, `RunningWords`,
 * `InboxList`, `WordSheet`), driven once from `GameApp` via the shared `useWakeRun` store.
 */
export function useWakeCues(): void {
  const wake = useWakeRun();
  const { on } = useSound();
  const prev = useRef<WakeCueView | null>(null);
  const id = wake?.id ?? null;
  const phase = wake?.phase ?? null;

  useEffect(() => {
    if (phase !== "waiting") return;
    if (on) preloadBank("word");
    return holdSound();
  }, [phase, on]);

  useEffect(() => {
    const next: WakeCueView = { id, phase };
    const cues = cuesForWakeStep(prev.current, next);
    prev.current = next;
    if (!soundOn()) return;
    for (const c of cues) play(c.cue, c);
  }, [id, phase]);
}
