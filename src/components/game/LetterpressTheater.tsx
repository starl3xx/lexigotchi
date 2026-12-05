"use client";
/**
 * Cast-Iron Screw Press Theater for the Weekend Letterpress.
 *
 * Renders a hand-inked printshop screw press (bolted iron arch, brass counterweight T-bar,
 * threaded shaft, beveled platen with gold die-plate, and walnut bed).
 *
 * Choreography (transform + opacity only, GPU-composited, reduced-motion safe):
 *  - `poised` (`voucher` / `signing`): press cocked at the top of its arch over 5 plain inanimate
 *    woodblock type sorts (never squishing living characters).
 *  - `stamping` (`pressing`): brass T-bar cranks in 2.5D, threaded shaft drives the heavy iron
 *    platen down onto the bed with a damped frame thud, warm amber seam glow, symmetrical ink &
 *    brass impact sparks, and the 5 type blocks pressing together. Held for at least MIN_STAMP_MS
 *    so fast relays still feel weighty.
 *  - `lifting` -> `revealed` (`done` + `mintedLetter`): platen lifts cleanly back into the arch,
 *    engraved golden glory rays bloom behind the bed, and a newly alive Grail `TileCharacter`
 *    pops up celebrating with eyes, gloves, and shoes.
 */
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { GLORY_CSS } from "@/lib/cardArt/glory";
import { holdSound, play, preloadBank, soundOn } from "@/lib/sound";
import { TileCharacter, usePrefersReducedMotion } from "./TileCharacter";
import { Button } from "./primitives";
import type { PressPhase } from "./useLetterpress";

export type TheaterStage = "poised" | "stamping" | "lifting" | "revealed";

const MIN_STAMP_MS = 950;
const LIFT_BEAT_MS = 240;

export interface LetterpressTheaterProps {
  inputs: readonly string[];
  phase: PressPhase;
  mintedLetter: string | null;
  pressesLeft?: number;
  nextPressNumber?: number;
  onDone?: () => void;
}

export function LetterpressTheater({
  inputs,
  phase,
  mintedLetter,
  pressesLeft = 0,
  nextPressNumber = 2,
  onDone,
}: LetterpressTheaterProps) {
  const reduced = usePrefersReducedMotion();
  const [stage, setStage] = useState<TheaterStage>(() =>
    phase === "done" && mintedLetter ? "revealed" : phase === "pressing" ? "stamping" : "poised",
  );
  const stampedAtRef = useRef<number | null>(phase === "pressing" ? Date.now() : null);
  const playedStampRef = useRef(false);
  const playedRevealRef = useRef(false);

  // Stage transition choreography: keep minimum stamp beat even if the relay finishes quickly.
  useEffect(() => {
    const timers: number[] = [];
    const later = (fn: () => void, ms: number) => {
      timers.push(window.setTimeout(fn, ms));
    };

    if (phase === "voucher" || phase === "signing" || phase === "idle") {
      stampedAtRef.current = null;
      playedStampRef.current = false;
      playedRevealRef.current = false;
      setStage("poised");
    } else if (phase === "pressing") {
      if (stampedAtRef.current === null) stampedAtRef.current = Date.now();
      playedRevealRef.current = false;
      setStage("stamping");
    } else if (phase === "done" && mintedLetter) {
      const elapsed = stampedAtRef.current === null ? MIN_STAMP_MS : Date.now() - stampedAtRef.current;
      const waitStamp = reduced || stampedAtRef.current === null ? 0 : Math.max(0, MIN_STAMP_MS - elapsed);
      if (waitStamp === 0 && (reduced || stampedAtRef.current === null)) {
        setStage("revealed");
      } else {
        later(() => {
          setStage("lifting");
          later(() => setStage("revealed"), LIFT_BEAT_MS);
        }, waitStamp);
      }
    }

    return () => {
      for (const id of timers) window.clearTimeout(id);
    };
  }, [phase, mintedLetter, reduced]);

  // Preload mail bank ("stamp", "rare") on mount and hold AudioContext open through stamping/lifting
  // so post-tx setTimeout cues aren't blocked by iOS WebKit auto-suspend.
  useEffect(() => {
    if (soundOn()) preloadBank("mail");
  }, []);
  useEffect(() => {
    if (stage !== "stamping" && stage !== "lifting") return;
    return holdSound();
  }, [stage]);

  // Desk audio cues keyed directly on the rendered stage so phase handoffs never cancel them.
  useEffect(() => {
    if (stage === "stamping" && !playedStampRef.current) {
      const fire = () => {
        if (playedStampRef.current) return;
        playedStampRef.current = true;
        if (soundOn()) play("stamp");
      };
      if (reduced) {
        fire();
        return;
      }
      const id = window.setTimeout(fire, 180);
      return () => window.clearTimeout(id);
    }
    if (stage === "revealed" && !playedRevealRef.current) {
      playedRevealRef.current = true;
      if (soundOn()) play("rare");
    }
  }, [stage, reduced]);

  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => setHidden(document.hidden);
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => document.removeEventListener("visibilitychange", sync);
  }, []);

  const caption =
    phase === "voucher"
      ? "Checking weekend allowance…"
      : phase === "signing"
        ? "Confirm in your wallet to press these 5 letters…"
        : stage === "stamping" || stage === "lifting"
          ? "Pressing 5 letters into 1 Grail…"
          : stage === "revealed" && mintedLetter
            ? `Freshly pressed: ${mintedLetter}`
            : "Ready on the press bed";

  const showInputs = stage !== "revealed";
  const showGrail = stage === "revealed" && Boolean(mintedLetter);
  const displayInputs = inputs.length === 5 ? inputs : ["?", "?", "?", "?", "?"];

  return (
    <div
      data-press-stage={stage}
      className="char-stage lp-stage relative mb-3 overflow-hidden rounded-2xl border-2 border-ink bg-paper px-4 pb-4 pt-3 text-center"
    >
      {/* Printer's registration crop marks in all four corners */}
      <span className="lp-reg lp-reg-tl" aria-hidden="true" />
      <span className="lp-reg lp-reg-tr" aria-hidden="true" />
      <span className="lp-reg lp-reg-bl" aria-hidden="true" />
      <span className="lp-reg lp-reg-br" aria-hidden="true" />

      {/* Subtle engraved horizontal proof rules flanking the press */}
      <div className="pointer-events-none absolute inset-x-6 top-1/2 hidden -translate-y-6 items-center justify-between opacity-20 sm:flex" aria-hidden="true">
        <div className="h-[1.5px] w-16" style={{ background: "#1b1714" }} />
        <div className="h-[1.5px] w-16" style={{ background: "#1b1714" }} />
      </div>

      {/* Centered Press Rig Arena */}
      <div
        data-paused={hidden ? "1" : undefined}
        className={`lp-rig relative mx-auto h-[238px] w-full max-w-[356px] select-none ${
          stage === "stamping" ? "is-stamping" : stage === "lifting" ? "is-lifting" : stage === "revealed" ? "is-revealed" : "is-poised"
        }`}
      >
        {/* Engraved golden glory rays behind the freshly pressed Grail */}
        {showGrail && (
          <div
            aria-hidden="true"
            className="lp-glory"
            style={{ "--asc-glory": GLORY_CSS } as CSSProperties}
          />
        )}

        {/* Warm amber pressure glow radiating from the bed seam */}
        <div className="lp-seam-glow" aria-hidden="true" />

        {/* Layer 1: Back Cast-Iron Press Arch & Bolted Walnut Bed */}
        <svg
          viewBox="0 0 356 238"
          className="pointer-events-none absolute inset-0 h-full w-full"
          aria-hidden="true"
        >
          {/* Recessed tabletop cast shadow under the press feet */}
          <ellipse cx="178" cy="222" rx="146" ry="8" fill="#1b1714" opacity="0.14" />

          {/* Sweeping cast-iron arch & side pillars (wider inner bay for 5 living tiles + full Grail cheer) */}
          <path
            d="M 38 216 L 38 96 C 38 52 94 34 178 34 C 262 34 318 52 318 96 L 318 216 L 294 216 L 294 100 C 294 68 248 56 178 56 C 108 56 62 68 62 100 L 62 216 Z"
            fill="#3b434b"
            stroke="#1b1714"
            strokeWidth="3"
            strokeLinejoin="round"
          />
          {/* Subtle metallic bevel highlight along outer arch shoulder */}
          <path
            d="M 44 208 L 44 97 C 44 59 96 41 178 41 C 260 41 312 59 312 97"
            fill="none"
            stroke="#64717d"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.7"
          />
          {/* Inner shadow rim under the iron arch */}
          <path
            d="M 66 100 C 66 72 110 60 178 60 C 246 60 290 72 290 100"
            fill="none"
            stroke="#1f252a"
            strokeWidth="2.5"
            strokeLinecap="round"
            opacity="0.75"
          />

          {/* Bolted cast-iron feet */}
          <rect x="26" y="206" width="46" height="14" rx="5" fill="#2c3339" stroke="#1b1714" strokeWidth="3" />
          <rect x="284" y="206" width="46" height="14" rx="5" fill="#2c3339" stroke="#1b1714" strokeWidth="3" />
          {/* Brass anchor bolts */}
          <circle cx="36" cy="213" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />
          <circle cx="62" cy="213" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />
          <circle cx="294" cy="213" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />
          <circle cx="320" cy="213" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />

          {/* Corner brass rivets on arch shoulders */}
          <circle cx="52" cy="88" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />
          <circle cx="304" cy="88" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />

          {/* Steel press plate lip (top at y=188 -> bottom=50px) */}
          <rect x="56" y="188" width="244" height="8" rx="3" fill="#d9d1c2" stroke="#1b1714" strokeWidth="2.5" />
          <line x1="62" y1="191" x2="294" y2="191" stroke="#fffcf4" strokeWidth="1.5" opacity="0.8" />

          {/* Heavy walnut wood press bed */}
          <rect x="50" y="195" width="256" height="22" rx="6" fill="#cfa563" stroke="#1b1714" strokeWidth="3" />
          {/* Wood grain detail */}
          <line x1="66" y1="202" x2="158" y2="202" stroke="#a67935" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
          <line x1="194" y1="209" x2="288" y2="209" stroke="#a67935" strokeWidth="1.8" strokeLinecap="round" opacity="0.55" />
          <line x1="84" y1="210" x2="136" y2="210" stroke="#f3d79e" strokeWidth="1.5" strokeLinecap="round" opacity="0.6" />
          {/* Brass bed plaque */}
          <rect x="156" y="200" width="44" height="11" rx="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.8" />
          <circle cx="162" cy="205.5" r="1.4" fill="#1b1714" />
          <circle cx="194" cy="205.5" r="1.4" fill="#1b1714" />
          <line x1="168" y1="205.5" x2="188" y2="205.5" stroke="#1b1714" strokeWidth="1.6" strokeLinecap="round" />
        </svg>

        {/* Layer 2: 5 plain inanimate woodblock type sorts -> newly alive celebrating Grail character */}
        <div className="pointer-events-none absolute inset-x-0 bottom-[50px] z-10 flex h-[106px] items-end justify-center">
          {showInputs && (
            <div className="lp-input-row flex items-end justify-center gap-1.5">
              {displayInputs.map((ch, i) => (
                <span
                  key={`${ch}-${i}`}
                  className={`lp-type-block flex h-10 w-9 items-center justify-center rounded-[7px] border-2 border-ink font-display text-lg font-extrabold text-ink ${
                    ch === "?" ? "is-unknown" : ""
                  }`}
                >
                  {ch}
                </span>
              ))}
            </div>
          )}

          {showGrail && mintedLetter && (
            <div className="lp-grail-pop relative z-10 flex items-end justify-center">
              <TileCharacter char={mintedLetter} size={62} state="celebrate" detail="full" />
            </div>
          )}
        </div>

        {/* Layer 3: Moving Threaded Screw & Cast-Iron Platen (clipped below the brass crown collar) */}
        <div className="pointer-events-none absolute inset-x-0 top-[44px] bottom-[44px] z-20 overflow-hidden" aria-hidden="true">
          <div className="lp-platen-assembly flex justify-center">
            <svg viewBox="0 0 356 132" className="h-[132px] w-full overflow-visible">
              {/* Threaded bronze screw shaft extending from collar down into platen yoke */}
              <rect x="169" y="-68" width="18" height="122" fill="#c9ba9b" stroke="#1b1714" strokeWidth="2.8" />
              <path
                d="M169 -58 L187 -62 M169 -50 L187 -54 M169 -42 L187 -46 M169 -34 L187 -38 M169 -26 L187 -30 M169 -18 L187 -22 M169 -10 L187 -14 M169 -2 L187 -6 M169 6 L187 2 M169 14 L187 10 M169 22 L187 18 M169 30 L187 26 M169 38 L187 34 M169 46 L187 42"
                stroke="#1b1714"
                strokeWidth="2"
                strokeLinecap="round"
                opacity="0.72"
              />
              <line x1="174" y1="-66" x2="174" y2="52" stroke="#fffcf4" strokeWidth="2" opacity="0.6" />

              {/* Upper yoke gusset */}
              <path
                d="M 146 56 L 156 46 L 200 46 L 210 56 Z"
                fill="#4b555f"
                stroke="#1b1714"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              {/* Main cast-iron platen slab */}
              <rect x="74" y="54" width="208" height="22" rx="6" fill="#3b434b" stroke="#1b1714" strokeWidth="3" />
              <line x1="82" y1="60" x2="274" y2="60" stroke="#6d7b88" strokeWidth="2.2" strokeLinecap="round" opacity="0.8" />
              {/* Four brass faceplate rivets */}
              <circle cx="88" cy="65" r="2.6" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              <circle cx="122" cy="65" r="2.6" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              <circle cx="234" cy="65" r="2.6" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              <circle cx="268" cy="65" r="2.6" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              {/* Embossed gold brass die-stamp plate under platen (bottom at y=83 -> y=127 in rig at translateY=0) */}
              <rect x="86" y="75" width="184" height="8" rx="2.5" fill="#e0a93b" stroke="#1b1714" strokeWidth="2.5" />
              <line x1="92" y1="78" x2="264" y2="78" stroke="#f9e29c" strokeWidth="1.5" opacity="0.85" />
            </svg>
          </div>
        </div>

        {/* Layer 4a: Fixed Crown Brass Collar (static SVG, never repainted during stamping) */}
        <svg
          viewBox="0 0 356 72"
          className="pointer-events-none absolute inset-x-0 top-0 z-30 h-[72px] w-full overflow-visible"
          aria-hidden="true"
        >
          {/* Short neck spindle between collar and T-bar hub */}
          <rect x="170" y="18" width="16" height="16" fill="#c9ba9b" stroke="#1b1714" strokeWidth="2.6" />
          {/* Central brass screw collar boss seated on crown */}
          <rect x="156" y="28" width="44" height="28" rx="5" fill="#e0a93b" stroke="#1b1714" strokeWidth="3" />
          <line x1="162" y1="34" x2="194" y2="34" stroke="#f9e29c" strokeWidth="2.5" strokeLinecap="round" />
          <circle cx="165" cy="42" r="2.2" fill="#1b1714" />
          <circle cx="191" cy="42" r="2.2" fill="#1b1714" />
        </svg>

        {/* Layer 4b: Spinning Counterweight T-Bar Flywheel (own HTML layer so lpCrank is GPU-composited in WebKit) */}
        <div
          className="lp-tbar pointer-events-none absolute inset-x-0 top-0 z-30 h-[72px] w-full"
          style={{ transformOrigin: "50% 22.222%" }}
          aria-hidden="true"
        >
          <svg viewBox="0 0 356 72" className="h-full w-full overflow-visible">
            <rect x="116" y="11" width="124" height="10" rx="5" fill="#e0a93b" stroke="#1b1714" strokeWidth="2.8" />
            <line x1="124" y1="14.5" x2="232" y2="14.5" stroke="#f9e29c" strokeWidth="2" strokeLinecap="round" />
            <circle cx="114" cy="16" r="9" fill="#e0a93b" stroke="#1b1714" strokeWidth="2.8" />
            <circle cx="111" cy="13" r="2.6" fill="#f9e29c" />
            <circle cx="242" cy="16" r="9" fill="#e0a93b" stroke="#1b1714" strokeWidth="2.8" />
            <circle cx="239" cy="13" r="2.6" fill="#f9e29c" />
            <rect x="166" y="7" width="24" height="18" rx="5" fill="#3b434b" stroke="#1b1714" strokeWidth="2.8" />
            <circle cx="178" cy="16" r="3.2" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.5" />
          </svg>
        </div>

        {/* Symmetrical Brass Sparks & Ink Puffs bursting from the platen seam on stamp */}
        {stage === "stamping" && (
          <div className="pointer-events-none absolute inset-x-0 bottom-[42px] z-30 flex justify-center" aria-hidden="true">
            <svg viewBox="0 0 356 60" className="h-[60px] w-full overflow-visible">
              <g className="lp-sparks-left" style={{ transformBox: "fill-box", transformOrigin: "right center" }}>
                <path d="M68 44 L46 38" stroke="#e0a93b" strokeWidth="3" strokeLinecap="round" />
                <path d="M70 48 L42 50" stroke="#1b1714" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M72 39 L56 26" stroke="#e0a93b" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="40" cy="34" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              </g>
              <g className="lp-sparks-right" style={{ transformBox: "fill-box", transformOrigin: "left center" }}>
                <path d="M288 44 L310 38" stroke="#e0a93b" strokeWidth="3" strokeLinecap="round" />
                <path d="M286 48 L314 50" stroke="#1b1714" strokeWidth="2.4" strokeLinecap="round" />
                <path d="M284 39 L300 26" stroke="#e0a93b" strokeWidth="2.6" strokeLinecap="round" />
                <circle cx="316" cy="34" r="3" fill="#e0a93b" stroke="#1b1714" strokeWidth="1.4" />
              </g>
            </svg>
          </div>
        )}
      </div>

      {/* Caption / Celebratory Outcome Footer */}
      {showGrail && mintedLetter ? (
        <div className="mt-1 flex flex-col items-center gap-2">
          <div>
            <h3 className="font-display text-lg font-extrabold text-ink">
              You pressed a {mintedLetter}!
            </h3>
            <p className="mt-0.5 text-xs text-ink/70">
              {pressesLeft > 0
                ? `Added to your Collection. You still have ${pressesLeft} press left this weekend (Press #${nextPressNumber}).`
                : "Added to your Collection. That’s all your presses for this weekend. Next window opens Saturday 00:00 UTC."}
            </p>
          </div>
          {onDone && (
            <Button size="sm" variant="teal" onClick={onDone}>
              Done
            </Button>
          )}
        </div>
      ) : (
        <p className="mt-1 inline-flex items-center justify-center gap-2 text-xs font-medium text-ink/70" role="status" aria-live="polite">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              stage === "stamping" ? "bg-gold animate-pulse" : "bg-teal"
            }`}
            aria-hidden="true"
          />
          {caption}
        </p>
      )}
    </div>
  );
}
