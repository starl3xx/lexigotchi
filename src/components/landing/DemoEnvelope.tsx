"use client";
/**
 * Zero-wallet pre-game hook on `/`: lets any visitor tear open a real Lexigotchi paper envelope
 * and watch five weighted letter characters climb out — using the game's actual mail art
 * (`lib/cardArt/mail.ts`), real pack draw odds (`lib/letterOdds.ts`), and living `TileCharacter`
 * sprites — before connecting a wallet.
 *
 * Imports zero wallet code and zero dictionary word lists (`tests/landing.test.ts`,
 * `tests/browser-word-list.test.ts`, `tests/landing-interactive.test.tsx`).
 */
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { ALPHABET } from "@/lib/economy";
import { fmtOdds, letterOdds, PACK_DRAWS, packsPer } from "@/lib/letterOdds";
import {
  CONTENTS,
  ENV,
  EYES,
  POSTMARK,
  SPARKLES,
  STAMP,
  STAMP_PLACE,
  STRIP,
  envBack,
  envFront,
  envStrip,
  envWindow,
  eyesArt,
  mailUri,
  postmarkArt,
  sparklesArt,
  stampArt,
} from "@/lib/cardArt/mail";
import { PRELAUNCH } from "@/lib/site";
import { TileCharacter, usePrefersReducedMotion } from "@/components/game/TileCharacter";
import { ArrowRight } from "@/components/game/ui/icons";

const W = 328;
const EK = W / ENV.w;
const ENV_H = ENV.h * EK;
const STRIP_H = STRIP.h * EK;
const TEAR_Y = ENV.tear * EK;
const STAGE_H = ENV_H + 22;

type Phase = "sealed" | "tearing" | "opened";

interface DemoPull {
  index: number;
  char: string;
  odds: number;
}

const ODDS = letterOdds();

/** Draw 5 letters using the game's exact dictionary weights, sorted common-to-rarest for suspense. */
export function drawDemoPack(rand: () => number = Math.random): DemoPull[] {
  const picks: DemoPull[] = [];
  for (let n = 0; n < PACK_DRAWS; n++) {
    let r = rand();
    let chosen = 0;
    for (let i = 0; i < ODDS.length; i++) {
      r -= ODDS[i];
      if (r <= 0) {
        chosen = i;
        break;
      }
      chosen = i;
    }
    picks.push({ index: chosen, char: ALPHABET[chosen].toLowerCase(), odds: ODDS[chosen] });
  }
  // Rarest letter climbs out last, just like the real MailSheet.
  picks.sort((a, b) => b.odds - a.odds || a.char.localeCompare(b.char));
  return picks;
}

let cachedArt: ReturnType<typeof makeArt> | null = null;
function makeArt() {
  return {
    back: mailUri(envBack(), ENV.w, ENV.h),
    front: mailUri(envFront(PACK_DRAWS), ENV.w, ENV.h),
    strip: mailUri(envStrip(), STRIP.w, STRIP.h),
    stamp: mailUri(stampArt(), STAMP.w, STAMP.h),
    postmark: mailUri(postmarkArt(), POSTMARK.w, POSTMARK.h),
    eyesOpen: mailUri(eyesArt("you"), EYES.w, EYES.h),
    eyesShut: mailUri(eyesArt("shut"), EYES.w, EYES.h),
    spark: mailUri(sparklesArt(0), SPARKLES.w, SPARKLES.h),
  };
}
const ART = () => (cachedArt ??= makeArt());

const Pic = ({ src, w, style, className }: { src: string; w: number; style?: CSSProperties; className?: string }) => (
  // eslint-disable-next-line @next/next/no-img-element -- local inline SVG data URI from lib/cardArt/mail
  <img src={src} width={w} alt="" draggable={false} className={className} style={{ display: "block", position: "absolute", maxWidth: "none", ...style }} />
);

export function DemoEnvelope() {
  const reduced = usePrefersReducedMotion();
  const [phase, setPhase] = useState<Phase>("sealed");
  const [pulls, setPulls] = useState<DemoPull[]>([]);
  const [shown, setShown] = useState(0);
  const [packCount, setPackCount] = useState(0);
  const [dragPct, setDragPct] = useState(0);
  const [scale, setScale] = useState(1);
  const fitRef = useRef<HTMLDivElement | null>(null);
  const dragStart = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const suppressClickRef = useRef(false);
  const tornRef = useRef(false);
  const timers = useRef<number[]>([]);

  useEffect(() => {
    const el = fitRef.current;
    if (!el) return;
    const measure = () => {
      if (el.clientWidth > 0) setScale(Math.min(1, el.clientWidth / W));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase]);

  const art = useMemo(() => ART(), []);
  const win = useMemo(() => envWindow(PACK_DRAWS), []);
  const eyeW = 30;
  const eyePitch = 36;
  const eyeLeft0 = win.x * EK + (win.w * EK - ((PACK_DRAWS - 1) * eyePitch + eyeW)) / 2;
  const eyeTop = (win.y + win.h / 2) * EK - (eyeW * EYES.h) / EYES.w / 2;

  const clearTimers = useCallback(() => {
    for (const t of timers.current) window.clearTimeout(t);
    timers.current = [];
  }, []);

  useEffect(() => clearTimers, [clearTimers]);

  const tear = useCallback(() => {
    if (tornRef.current) return;
    tornRef.current = true;
    clearTimers();
    const drawn = drawDemoPack();
    setPulls(drawn);
    setDragPct(1);
    setPackCount((c) => c + 1);
    if (reduced) {
      setShown(PACK_DRAWS);
      setPhase("opened");
      return;
    }
    setPhase("tearing");
    setShown(0);
    for (let i = 1; i <= PACK_DRAWS; i++) {
      const delay = i === PACK_DRAWS ? 160 + i * 190 : 120 + i * 150;
      const id = window.setTimeout(() => {
        setShown(i);
        if (i === PACK_DRAWS) setPhase("opened");
      }, delay);
      timers.current.push(id);
    }
  }, [reduced, clearTimers]);

  const suppressNextClick = () => {
    suppressClickRef.current = true;
    const id = window.setTimeout(() => {
      suppressClickRef.current = false;
    }, 0);
    timers.current.push(id);
  };

  const reset = () => {
    clearTimers();
    tornRef.current = false;
    suppressClickRef.current = false;
    setPhase("sealed");
    setPulls([]);
    setShown(0);
    setDragPct(0);
  };

  const onStripDown = (e: RPointerEvent<HTMLButtonElement>) => {
    if (tornRef.current) return;
    suppressClickRef.current = false;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragStart.current = { id: e.pointerId, x: e.clientX, moved: false };
  };

  const dragDistancePx = Math.max(1, W * scale * 0.55);

  const onStripMove = (e: RPointerEvent<HTMLButtonElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== e.pointerId || tornRef.current) return;
    const dx = Math.max(0, e.clientX - start.x);
    if (dx > 6) start.moved = true;
    const pct = Math.min(1, dx / dragDistancePx);
    setDragPct(pct);
    if (pct >= 0.72) {
      dragStart.current = null;
      suppressNextClick();
      tear();
    }
  };

  const onStripUp = (e: RPointerEvent<HTMLButtonElement>) => {
    const start = dragStart.current;
    if (!start || start.id !== e.pointerId) return;
    dragStart.current = null;
    if (tornRef.current) return;
    const livePct = Math.min(1, Math.max(0, e.clientX - start.x) / dragDistancePx);
    if (!start.moved || livePct >= 0.45) {
      suppressNextClick();
      tear();
    } else {
      // Cancelled pull: snap back and suppress only the immediate follow-up click event.
      suppressNextClick();
      setDragPct(0);
    }
  };

  const onStripClick = () => {
    if (suppressClickRef.current) {
      suppressClickRef.current = false;
      return;
    }
    tear();
  };

  const rarest = pulls.length > 0 ? pulls[pulls.length - 1] : null;
  const rarestPacks = rarest ? Math.max(1, Math.round(packsPer(rarest.odds, PACK_DRAWS))) : null;
  const paymasterOn = process.env.NEXT_PUBLIC_PAYMASTER_ENABLED === "1";

  return (
    <div className="cel mt-8 rounded-3xl bg-card p-6 sm:p-8">
      <div className="grid items-center gap-8 lg:grid-cols-[340px_1fr]">
        {/* Envelope / Opened letter stage (no overflow-hidden so the strip can nudge and slide out freely) */}
        <div ref={fitRef} className="flex min-w-0 w-full flex-col items-center">
          {phase === "sealed" ? (
            <div className="relative shrink-0" style={{ width: Math.round(W * scale), height: Math.round(STAGE_H * scale) }}>
            <div
              className="relative"
              style={{
                width: W,
                height: STAGE_H,
                transform: scale < 1 ? `scale(${scale})` : undefined,
                transformOrigin: "top left",
              }}
            >
              <Pic src={art.back} w={W} style={{ left: 0, top: 0 }} className="mail-piece" />
              {/* Blinking eyes waiting inside the window */}
              {Array.from({ length: PACK_DRAWS }, (_, i) => (
                <span
                  key={i}
                  className="mail-eyes is-awake"
                  style={{
                    left: eyeLeft0 + i * eyePitch,
                    top: eyeTop,
                    width: eyeW,
                    height: (eyeW * EYES.h) / EYES.w,
                    ["--d" as string]: `${-((i * 1.37) % 4.6)}s`,
                  }}
                >
                  <Pic src={art.eyesOpen} w={eyeW} className="mail-eyes-open" />
                  <Pic src={art.eyesShut} w={eyeW} className="mail-eyes-shut" />
                </span>
              ))}
              <Pic src={art.front} w={W} style={{ left: 0, top: 0 }} className="mail-piece" />
              {/* Stamp + postmark */}
              <Pic
                src={art.stamp}
                w={STAMP.w * EK}
                style={{ left: (STAMP_PLACE.x - 10) * EK, top: (STAMP_PLACE.y - 10) * EK }}
                className="mail-piece"
              />
              <Pic
                src={art.postmark}
                w={POSTMARK.w * EK}
                style={{ left: (STAMP_PLACE.x - 196) * EK, top: (STAMP_PLACE.y + 8) * EK }}
                className="mail-piece"
              />
              {/* Address & Contents lettering */}
              <span
                aria-hidden
                className="mail-piece mail-serif font-medium tracking-wide text-ink"
                style={{ left: 96 * EK, top: 176 * EK, fontSize: 13 }}
              >
                Sample pack #{packCount + 1}
              </span>
              <span
                aria-hidden
                className="mail-piece text-ink/70"
                style={{ left: 96 * EK, top: 238 * EK, fontSize: 11 }}
              >
                No wallet needed
              </span>
              <span
                aria-hidden
                className="mail-piece text-center text-ink/70"
                style={{
                  left: CONTENTS.x * EK,
                  top: (CONTENTS.y + 24) * EK,
                  width: CONTENTS.w * EK,
                  fontSize: 9.5,
                  lineHeight: 1.35,
                }}
              >
                <span className="block">Contents:</span>
                <strong className="text-ink">5 letters</strong>
              </span>
              {/* Interactive candy tear strip */}
              <button
                type="button"
                aria-label="Pull red strip to tear open sample pack"
                onClick={onStripClick}
                onPointerDown={onStripDown}
                onPointerMove={onStripMove}
                onPointerUp={onStripUp}
                onPointerCancel={() => {
                  dragStart.current = null;
                  setDragPct(0);
                }}
                className="mail-grab is-ready mail-nudge"
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: W,
                  height: STRIP_H + 8,
                  touchAction: "none",
                  transform: dragPct > 0 ? `translateX(${Math.round(dragPct * 120)}px) rotate(${(dragPct * 4).toFixed(1)}deg)` : undefined,
                  opacity: Math.max(0.25, 1 - dragPct * 0.7),
                }}
              >
                <Pic src={art.strip} w={W} style={{ left: 0, top: 0 }} />
              </button>
              <span
                aria-hidden
                className="mail-piece text-ink/70"
                style={{ left: 0, top: TEAR_Y + ENV_H - TEAR_Y + 2, width: W, textAlign: "center", fontSize: 11 }}
              >
                Drag or tap the red strip to tear
              </span>
            </div>
            </div>
          ) : (
            <div className="w-full max-w-[360px] py-3">
              <div className="flex items-end justify-center gap-1.5 sm:gap-2">
                {pulls.map((p, idx) => {
                  const visible = idx < shown;
                  const isRarestPull = idx === pulls.length - 1;
                  return (
                    <div
                      key={`${packCount}-${idx}`}
                      className={`relative flex flex-col items-center transition-all duration-300 ${
                        visible ? "translate-y-0 opacity-100" : "translate-y-4 opacity-0"
                      }`}
                    >
                      {isRarestPull && visible && (
                        <Pic
                          src={art.spark}
                          w={76}
                          style={{ left: "50%", top: -10, transform: "translateX(-50%)" }}
                          className="mail-piece opacity-85"
                        />
                      )}
                      <TileCharacter
                        char={p.char}
                        detail="full"
                        state={isRarestPull && visible ? "celebrate" : "idle"}
                        size={isRarestPull ? 62 : 54}
                        index={idx}
                      />
                      <span className="fact mt-1 text-xs text-ink/70">{fmtOdds(p.odds)}</span>
                    </div>
                  );
                })}
              </div>
              {rarest && phase === "opened" && (
                <p className="mt-4 text-center text-sm text-ink/70">
                  Rarest pull: <strong className="text-ink">{rarest.char}</strong>{" "}
                  ({fmtOdds(rarest.odds)} per letter{rarestPacks && rarestPacks > 1 ? ` · about 1 in ${rarestPacks} packs` : ""})
                </p>
              )}
            </div>
          )}
        </div>

        {/* Copy + actions */}
        <div className="min-w-0">
          <h3 className="font-display text-2xl font-extrabold leading-tight text-ink sm:text-3xl">
            {phase === "opened" ? "Now pull your real five free letters." : "See what’s inside a five-letter pack."}
          </h3>
          <p className="mt-2.5 text-base leading-relaxed text-ink/70">
            {phase === "opened"
              ? "Every real pack uses these exact letter odds, minted onchain into your wallet. Collect five letters, raise them to UPPERCASE, and claim a word nobody else can own."
              : "Every pack arrives sealed in the mail with five living letters weighted by the real dictionary. Tear this sample right here to see how a pull feels."}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            {phase === "sealed" ? (
              <button
                type="button"
                onClick={tear}
                className="press inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-5 py-3 font-display text-base font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
              >
                Tear open sample pack
              </button>
            ) : (
              <>
                <Link
                  href="/play"
                  prefetch={false}
                  className="press inline-flex select-none items-center justify-center gap-2 rounded-xl border-[3px] border-ink bg-candy-deep px-5 py-3 font-display text-base font-extrabold text-paper [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
                >
                  {PRELAUNCH ? "Coming soon" : "Claim your real 5 free letters"}
                  {!PRELAUNCH && <ArrowRight weight="bold" size={18} aria-hidden />}
                </Link>
                <button
                  type="button"
                  onClick={reset}
                  className="press inline-flex select-none items-center justify-center rounded-xl border-[3px] border-ink bg-paper px-4 py-3 font-display text-sm font-extrabold text-ink [--sh:3px] [box-shadow:3px_3px_0_#1b1714]"
                >
                  Tear another sample
                </button>
              </>
            )}
          </div>
          <p className="mt-3 text-xs leading-relaxed text-ink/70">
            {paymasterOn
              ? "Sample letters are just for practice. Real starter packs live on Base, with gas covered on smart wallets."
              : "Sample letters are just for practice. Your real free pack of 5 letters plus 10 daily letters waits inside the game."}
          </p>
        </div>
      </div>
    </div>
  );
}
