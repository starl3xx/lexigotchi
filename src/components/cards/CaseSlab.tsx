"use client";
/**
 * The pure 3D Collector's case slab (decisions.md #42, #89) without any game-state or CardBack
 * dependency, so standalone share pages (`/s/[text]` via ./ShowcaseCase) can render a draggable
 * plastic case without bundling the game's wallet/Farcaster stack.
 *
 * Callers inside the game use `./CardCase`, which wraps this slab with `useCollabLook` and the
 * live `<CardBack />`.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { svgDataUri, svgDoc } from "@/lib/cardArt/engrave";
import { BAR_MODULES, barcodeBars } from "@/lib/cardArt/caseArt";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { LOGO, logoB } from "@/lib/cardArt/logo";
import { cardDate } from "@/lib/cardFacts";
import { usePrefersReducedMotion } from "../game/motionPrefs";
import { FlipIcon } from "./CardTurn";

/** How the case rests: a little turned, so its thickness shows (degrees). */
export const CASE_REST = { x: -5, y: -14 } as const;
/** How long it takes to turn over, or to settle on a side when let go. */
export const CASE_TURN_MS = 560;
/** How far a pointer moves before a press becomes a drag (px): a tap on the card is not a turn. */
const DRAG_START = 5;
/** Degrees turned per pixel dragged sideways, and tilted per pixel up or down (a mouse only). */
const TURN_PER_PX = 0.55;
const TILT_PER_PX = 0.3;
export const TILT_MAX = 12;

/** Edge-on taper factor: 1 when flat (0°/180°), 0.25 when edge-on (90°/270°). */
function edgeTiltScale(yDeg: number): number {
  return 0.25 + 0.75 * Math.abs(Math.cos((yDeg * Math.PI) / 180));
}

/**
 * Vertical tilt for a mouse drag: full ±TILT_MAX when inspecting front or back, tapering gently
 * toward upright as the slab turns edge-on (90°/270°) so corners never seesaw outside the stage.
 */
export function dragTilt(dy: number, yDeg: number): number {
  const clamped = Math.max(-TILT_MAX, Math.min(TILT_MAX, CASE_REST.x - dy * TILT_PER_PX));
  return clamped * edgeTiltScale(yDeg);
}

/**
 * Caps interpolated vertical tilt during a settle/flip turn so a flip clicked while a mouse drag's
 * ±TILT_MAX pitch is still settling never carries a steep tilt through edge-on (90°/270°).
 */
export function settleTilt(rawX: number, yDeg: number): number {
  const limit = Math.max(Math.abs(CASE_REST.x), TILT_MAX * edgeTiltScale(yDeg));
  return Math.max(-limit, Math.min(limit, rawX));
}

/** The angle the case rests at on a side (degrees round its upright axis): `turns` half-turns from the front. */
export function restAngle(turns: number): number {
  return turns * 180 + CASE_REST.y;
}

/** Whether an angle shows the case's back: past edge-on, either way round. */
export function showsBack(degrees: number): boolean {
  const a = ((degrees % 360) + 360) % 360;
  return a > 90 && a < 270;
}

/**
 * The side a dragged case rests on when let go, in half-turns from the front: the one that is
 * showing. It splits at edge-on, where `showsBack` does, so settling never passes edge-on.
 */
export function nearestSide(degrees: number): number {
  return Math.round(degrees / 180);
}

/** The settle's easing: fast, then gentle (an ease-out cubic). */
const ease = (t: number) => 1 - Math.pow(1 - t, 3);

/** Whether a count of half-turns shows the back. */
export function isBackSide(turns: number): boolean {
  return ((turns % 2) + 2) % 2 === 1;
}

/** The game's seal in colour (lib/cardArt/logo, B), round, as a picture a label can show. */
let sealUri: string | null = null;
const seal = () => (sealUri ??= svgDataUri(svgDoc(logoB({ round: true }), LOGO, LOGO)));

/** The sticker's made-up barcode is shared with the server's pictures of a cased card (lib/cardArt/caseArt). */
export { BAR_MODULES, barcodeBars };

/** How many chords draw each rounded corner of the case's side (9 keeps chord sag <0.4% of radius). */
export const CORNER_STEPS = 9;

/**
 * The pieces of the side's four rounded corners, as numbers: each corner's centre (`right` and
 * `bottom` say which of the case's sides it is near), the middle of each chord from the centre in
 * units of the corner's radius (`dx`, `dy`), the chord's length in the same units, and the way it
 * runs (`turn`, degrees). The straight runs end where a corner's first chord begins, so the side is
 * closed all the way round.
 */
export function caseCorners(steps = CORNER_STEPS) {
  const step = 90 / steps;
  const rad = Math.PI / 180;
  const corners = [
    { right: false, bottom: false, from: 180 },
    { right: true, bottom: false, from: 270 },
    { right: true, bottom: true, from: 0 },
    { right: false, bottom: true, from: 90 },
  ];
  return corners.flatMap((c) =>
    Array.from({ length: steps }, (_, k) => {
      const at = c.from + (k + 0.5) * step;
      const mid = Math.cos((step / 2) * rad);
      return {
        right: c.right,
        bottom: c.bottom,
        dx: mid * Math.cos(at * rad),
        dy: mid * Math.sin(at * rad),
        length: 2 * Math.sin((step / 2) * rad),
        turn: at + 90,
      };
    }),
  );
}

/** Where each corner chord stands, in the case's own measures (--cc-r is the corner's radius). */
const CORNER_PIECES = caseCorners().map((p) => {
  const f = (n: number) => n.toFixed(4);
  return {
    left: `calc(${p.right ? "100% - var(--cc-r)" : "var(--cc-r)"} + var(--cc-r) * ${f(p.dx)})`,
    top: `calc(${p.bottom ? "100% - var(--cc-r)" : "var(--cc-r)"} + var(--cc-r) * ${f(p.dy)})`,
    // a hair longer than the chord, so no seam shows between two pieces
    width: `calc(var(--cc-r) * ${f(p.length)} + 0.5px)`,
    transform: `translate(-50%, -50%) rotate(${p.turn.toFixed(1)}deg) rotateX(90deg)`,
  } satisfies CSSProperties;
});

/**
 * The case's sticker: the game's seal, "Authenticated" and the day the word was cased, and a
 * made-up barcode over the site's address. Nothing on it says what the card says.
 */
function Sticker({ since, code }: { since?: number | null; code: string }) {
  const bars = barcodeBars(code);
  return (
    <>
      <i aria-hidden className="cc-seal" style={{ backgroundImage: `url("${seal()}")` }} />
      <span className="cc-auth">
        <span>Authenticated</span>
        {since ? <b>{cardDate(Math.floor(since / 1000))}</b> : null}
      </span>
      <span className="cc-code">
        <svg aria-hidden className="cc-bars" viewBox={`0 0 ${BAR_MODULES} 10`} preserveAspectRatio="none" shapeRendering="crispEdges">
          <path d={bars.map((b) => `M${b.x} 0h${b.w}v10h-${b.w}z`).join("")} fill="currentColor" />
        </svg>
        <span className="cc-site">lexigotchi.fun</span>
      </span>
    </>
  );
}

export function CaseSlab({
  front,
  backContent,
  ink = CARD_LOOKS.Rare.ink,
  code,
  barcodeSeed,
  since,
  drag = false,
  onFlip,
  className = "",
}: {
  /** The card's front: the word standing in its scene (scenes/SceneFrame). */
  front: ReactNode;
  /** The card's back, mounted lazily the first time the slab is turned over. */
  backContent?: ReactNode;
  /** Sticker ink color. */
  ink?: string;
  /** Accessible name seed (usually the word). */
  code?: string;
  /** Barcode seed (defaults to `code` or `"lexigotchi"`). */
  barcodeSeed?: string;
  /** When the word went into its case (ms), for the sticker's "Authenticated" day. Unknown: the sticker leaves it out. */
  since?: number | null;
  /** Turn it with a drag too (an opened word's card). Off where a drag means something else. */
  drag?: boolean;
  onFlip?: (back: boolean) => void;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  const [turns, setTurns] = useState(0);
  const back = isBackSide(turns);
  const [seen, setSeen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const slab = useRef<HTMLDivElement>(null);
  const faces = useRef<{ front: HTMLDivElement | null; back: HTMLDivElement | null }>({ front: null, back: null });
  const frontBtn = useRef<HTMLButtonElement>(null);
  const backBtn = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const from = useRef<{ px: number; py: number; y: number; tilt: boolean; started: boolean } | null>(null);
  const at = useRef<{ y: number; x: number }>({ y: CASE_REST.y, x: CASE_REST.x });

  const draw = (y: number, x: number) => {
    at.current = { y, x };
    if (slab.current) slab.current.style.transform = `rotateX(${x.toFixed(1)}deg) rotateY(${y.toFixed(1)}deg)`;
    const backUp = showsBack(y);
    if (faces.current.front) faces.current.front.style.visibility = backUp ? "hidden" : "visible";
    if (faces.current.back) faces.current.back.style.visibility = backUp ? "visible" : "hidden";
  };
  useLayoutEffect(() => {
    draw(at.current.y, at.current.x);
    return () => cancelAnimationFrame(frame.current);
  }, []);

  const settle = (next: number, refocus: boolean) => {
    const nowBack = isBackSide(next);
    if (nowBack) setSeen(true);
    setTurns(next);
    if (nowBack !== back) onFlip?.(nowBack);
    cancelAnimationFrame(frame.current);
    const start = { ...at.current };
    const end = restAngle(next);
    const handFocus = () => {
      if (refocus) (nowBack ? backBtn : frontBtn).current?.focus({ preventScroll: true });
    };
    const done = () => {
      draw(end, CASE_REST.x);
      handFocus();
    };
    if (reduced) {
      draw(end, CASE_REST.x);
      frame.current = requestAnimationFrame(handFocus);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / CASE_TURN_MS);
      if (t >= 1) return done();
      const k = ease(t);
      const nextY = start.y + (end - start.y) * k;
      const nextX = start.x + (CASE_REST.x - start.x) * k;
      draw(nextY, settleTilt(nextX, nextY));
      frame.current = requestAnimationFrame(step);
    };
    frame.current = requestAnimationFrame(step);
  };

  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag || reduced || e.button !== 0 || (e.target as Element).closest("button")) return;
    from.current = { px: e.clientX, py: e.clientY, y: at.current.y, tilt: e.pointerType === "mouse", started: false };
  };
  const up = () => {
    const f = from.current;
    from.current = null;
    if (!f?.started) return;
    setDragging(false);
    settle(nearestSide(at.current.y), false);
  };

  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const f = from.current;
    if (!f) return;
    const dx = e.clientX - f.px;
    const dy = e.clientY - f.py;
    if (e.pointerType === "mouse" && e.buttons === 0) return up();
    if (!f.started) {
      if (Math.abs(dx) < DRAG_START && (!f.tilt || Math.abs(dy) < DRAG_START)) return;
      if (!f.tilt && Math.abs(dx) <= Math.abs(dy)) {
        from.current = null;
        return;
      }
      f.started = true;
      cancelAnimationFrame(frame.current);
      f.y = at.current.y;
      f.px = e.clientX;
      f.py = e.clientY;
      setSeen(true);
      setDragging(true);
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* nothing to hold */
      }
      return;
    }
    const nextY = f.y + dx * TURN_PER_PX;
    draw(nextY, f.tilt ? dragTilt(dy, nextY) : CASE_REST.x);
  };

  const W = code ?? "case";
  const seed = barcodeSeed ?? code ?? "lexigotchi";
  const flipButton = (isBack: boolean) => (
    <button
      ref={isBack ? backBtn : frontBtn}
      type="button"
      className="sc-flip"
      onClick={() => settle(turns + 1, true)}
      aria-label={isBack ? `Show ${W}’s front` : `Turn ${W} over`}
      title={isBack ? "Show the front" : "Turn it over"}
    >
      <FlipIcon />
    </button>
  );
  const sticker = <Sticker since={since} code={seed} />;
  const face = (isBack: boolean, card: ReactNode) => (
    <div
      ref={(el) => {
        faces.current[isBack ? "back" : "front"] = el;
      }}
      className={`cc-face ${isBack ? "cc-backface" : "cc-frontface"}`}
      inert={back !== isBack}
      aria-hidden={back !== isBack || undefined}
    >
      <i aria-hidden className="cc-plastic" />
      <div className={`cc-label ${isBack ? "cc-label-back" : "cc-label-front"}`} aria-hidden={isBack || undefined}>
        {sticker}
      </div>
      <div className="cc-well">
        <div className="cc-card">
          {card}
          {flipButton(isBack)}
        </div>
      </div>
      <i aria-hidden className="cc-gloss" />
    </div>
  );

  return (
    <div
      className={`cc ${back ? "is-back" : ""} ${dragging ? "is-dragging" : ""} ${drag && !reduced ? "cc-drag" : ""} ${className}`}
      style={{ "--cc-ink": ink } as CSSProperties}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onPointerLeave={() => {
        if (from.current && !from.current.started) from.current = null;
      }}
    >
      <div ref={slab} className="cc-slab">
        {face(false, front)}
        {face(true, seen ? backContent : null)}
        <i aria-hidden className="cc-edge cc-edge-l" />
        <i aria-hidden className="cc-edge cc-edge-r" />
        <i aria-hidden className="cc-edge cc-edge-t" />
        <i aria-hidden className="cc-edge cc-edge-b" />
        {CORNER_PIECES.map((style, i) => (
          <i key={i} aria-hidden className="cc-edge cc-corner" style={style} />
        ))}
      </div>
    </div>
  );
}

/**
 * A case with nothing in it but a card's art, for the Shop's own card of the case: still, flat,
 * and with no word on it.
 */
export function CaseThumb({ children }: { children: ReactNode }) {
  return (
    <div className="cc cc-thumb" style={{ "--cc-ink": CARD_LOOKS.Rare.ink } as CSSProperties}>
      <div className="cc-slab">
        <div className="cc-face cc-frontface">
          <i aria-hidden className="cc-plastic" />
          <div className="cc-label cc-label-front">
            <Sticker code="lexigotchi" />
          </div>
          <div className="cc-well">
            <div className="cc-card">{children}</div>
          </div>
          <i aria-hidden className="cc-gloss" />
        </div>
      </div>
    </div>
  );
}
