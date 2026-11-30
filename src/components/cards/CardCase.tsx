"use client";
/**
 * A word's card in its plastic case (decisions.md #42; lib/shop/cases says what a case is): a clear
 * slab, the kind a graded trading card is sealed in, with a paper label across the top and the
 * card held in a well (starl3xx, 2026-11-25: "a plastic case (like PSA-rated cards)... should be
 * able to rotate like the card does now"; then "the plastic case is SO COOL").
 *
 * It stands in for ./SceneCard wherever a cased word's card is in focus, and it is the card's one
 * turn: the case turns over, and the card's back is in its other side. There is no second flip
 * inside it.
 *
 * - **The sticker says nothing the card says** (decisions.md #89; starl3xx, 2026-11-30: "the
 *   sticker shouldn't repeat anything that's already on the card. It should have the Lexigotchi
 *   seal (but it should fit on/inside the sticker), 'Authenticated [date]' fake barcode +
 *   lexigotchi.fun"). It is on the front: the game's seal, inside the sticker's inner rule;
 *   "Authenticated" and the day the word went into its case (left out while that isn't known);
 *   a made-up barcode (`barcodeBars`, from the word, so each case's is its own); and the site.
 *   It never names the word, its number, or its rarity: the card under it says those. It is set
 *   in Söhne (the owner, the same day: "text on the sticker should be Sohne, not serif"), in
 *   sentence case: Söhne capitals are how the game sets a word.
 * - **The back has no label of its own** (the same day: "there shouldn't be anything on the label
 *   on the back; it should be 'see through' to see the sticker/s on the front"). The plastic is
 *   clear there, and the front's sticker shows through it, mirrored, as it would from behind.
 * - **The side goes all the way round**: four straight runs, and each rounded corner in short
 *   chords (`caseCorners`), so a turned case shows a whole side (the runs alone left the corners
 *   open).
 * - **It turns with its corner button, and with a drag where `drag` is set** (an opened word; the
 *   Today stage's drag is the swipe between words). A drag is sideways only on a touch screen, so
 *   the page still scrolls under a finger. Let go, it rests on the nearer side, a little turned so
 *   the case's thickness shows.
 * - **It draws only while it is being turned.** There is no idle spin and no loop. Every angle,
 *   a drag's and the settle's, is written straight to the element, a frame at a time, with no CSS
 *   transition and no render (a restarted transition each frame cost a third of a core on the
 *   card's lean).
 * - **Which side shows is decided here, from the angle,** on every frame it is drawn, never by
 *   `backface-visibility`: WebKit doesn't hide these sides from behind, and drew the back mirrored
 *   over the front in the middle of a turn. So a let-go case rests on the side that is showing
 *   (`nearestSide` splits at the same 90 degrees), and no turn ever shows a side from behind.
 * - Under reduced motion nothing turns: the sides swap, and there is no drag.
 * - The back is the card's own (./CardBack), still: the live light isn't drawn under the plastic.
 */
import { useLayoutEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { svgDataUri, svgDoc } from "@/lib/cardArt/engrave";
import { CARD_LOOKS } from "@/lib/cardArt/looks";
import { LOGO, logoB } from "@/lib/cardArt/logo";
import { cardDate } from "@/lib/cardFacts";
import { Rng } from "@/lib/rng";
import { usePrefersReducedMotion } from "../game/TileCharacter";
import type { OwnedWord } from "../game/state";
import { CardBack } from "./CardBack";
import { FlipIcon } from "./SceneCard";
import { collabCardLook } from "@/lib/collabLook";
import { useCollabLook } from "@/components/game/collabLooksContext";

/** How the case rests: a little turned, so its thickness shows (degrees). */
export const CASE_REST = { x: -5, y: -14 } as const;
/** How long it takes to turn over, or to settle on a side when let go. */
export const CASE_TURN_MS = 560;
/** How far a pointer moves before a press becomes a drag (px): a tap on the card is not a turn. */
const DRAG_START = 5;
/** Degrees turned per pixel dragged sideways, and tilted per pixel up or down (a mouse only). */
const TURN_PER_PX = 0.55;
const TILT_PER_PX = 0.3;
const TILT_MAX = 22;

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

/** How many modules (the thinnest bar's width) the sticker's barcode is across. */
export const BAR_MODULES = 64;

/**
 * The bars of a sticker's made-up barcode, in modules: a guard of two thin bars at each end, and
 * between them bars 1 to 3 modules wide with gaps of 1 or 2, drawn from `seed` (the word), so each
 * case's sticker is its own and the same every time it is drawn. It encodes nothing.
 */
export function barcodeBars(seed: string): { x: number; w: number }[] {
  // FNV-1a: the seed's characters to a number for the seeded RNG
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  const rng = new Rng(h);
  const last = BAR_MODULES - 1;
  const bars = [
    { x: 0, w: 1 },
    { x: 2, w: 1 },
  ];
  // the bars end a gap before the closing guard's first bar
  for (let x = 4; ; ) {
    const w = 1 + rng.int(3);
    if (x + w > last - 3) break;
    bars.push({ x, w });
    x += w + 1 + rng.int(2);
  }
  bars.push({ x: last - 2, w: 1 }, { x: last, w: 1 });
  return bars;
}

/** How many chords draw each rounded corner of the case's side. */
export const CORNER_STEPS = 3;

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

export function CardCase({
  word,
  front,
  since,
  drag = false,
  onFlip,
  className = "",
}: {
  word: OwnedWord;
  /** The card's front: the word standing in its scene (scenes/SceneFrame). */
  front: ReactNode;
  /** When the word went into its case (ms), for the sticker's "Authenticated" day. Unknown: the sticker leaves it out. */
  since?: number | null;
  /** Turn it with a drag too (an opened word's card). Off where a drag means something else. */
  drag?: boolean;
  onFlip?: (back: boolean) => void;
  className?: string;
}) {
  const reduced = usePrefersReducedMotion();
  // Half-turns from the front. Odd is the back. It only ever counts on from where it is, so the
  // button always turns the case the same way round.
  const [turns, setTurns] = useState(0);
  const back = isBackSide(turns);
  // The back's story is read the first time the back is asked for, as a card's is.
  const [seen, setSeen] = useState(false);
  const [dragging, setDragging] = useState(false);

  const slab = useRef<HTMLDivElement>(null);
  const faces = useRef<{ front: HTMLDivElement | null; back: HTMLDivElement | null }>({ front: null, back: null });
  const frontBtn = useRef<HTMLButtonElement>(null);
  const backBtn = useRef<HTMLButtonElement>(null);
  const frame = useRef(0);
  const from = useRef<{ px: number; py: number; y: number; tilt: boolean; started: boolean } | null>(null);
  // where the case is drawn now: its angle round the upright axis, and its tilt
  const at = useRef<{ y: number; x: number }>({ y: CASE_REST.y, x: CASE_REST.x });

  /** Draw the case at an angle: its transform, and the one side that shows from there. */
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

  /** Turn to a side (half-turns from the front), from wherever the case is, and say so. */
  const settle = (next: number, refocus: boolean) => {
    const nowBack = isBackSide(next);
    if (nowBack) setSeen(true);
    setTurns(next);
    if (nowBack !== back) onFlip?.(nowBack);
    cancelAnimationFrame(frame.current);
    const start = { ...at.current };
    const end = restAngle(next);
    // the button that was pressed is on the side now hidden: its twin takes the focus
    const handFocus = () => {
      if (refocus) (nowBack ? backBtn : frontBtn).current?.focus({ preventScroll: true });
    };
    const done = () => {
      draw(end, CASE_REST.x);
      handFocus();
    };
    if (reduced) {
      // The sides swap at once. The focus waits a frame: this runs inside the press, before the
      // render that lets the new side be reached (it is `inert` until then, and a focus on an
      // inert button is refused, which left the focus on the side just hidden: Bugbot on #236).
      draw(end, CASE_REST.x);
      frame.current = requestAnimationFrame(handFocus);
      return;
    }
    const t0 = performance.now();
    const step = (now: number) => {
      const t = Math.min(1, (now - t0) / CASE_TURN_MS);
      if (t >= 1) return done();
      const k = ease(t);
      draw(start.y + (end - start.y) * k, start.x + (CASE_REST.x - start.x) * k);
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
    // A mouse moving with no button held turns nothing: a press let go somewhere else leaves no
    // drag behind, and a turn whose release was never seen (the pointer couldn't be held, and it
    // was let go outside the case) ends here, on the side that is showing.
    if (e.pointerType === "mouse" && e.buttons === 0) return up();
    if (!f.started) {
      if (Math.abs(dx) < DRAG_START && (!f.tilt || Math.abs(dy) < DRAG_START)) return;
      // A finger turns the case only with a move that is more sideways than up-and-down: the
      // other is the page scrolling, and a scroll that drifts sideways must not start a turn.
      if (!f.tilt && Math.abs(dx) <= Math.abs(dy)) {
        from.current = null;
        return;
      }
      f.started = true;
      cancelAnimationFrame(frame.current);
      f.y = at.current.y; // from where a settle in flight had got to
      f.px = e.clientX;
      f.py = e.clientY;
      setSeen(true);
      setDragging(true);
      // the turn goes on when the pointer leaves the case; a pointer that can't be held (it has
      // already ended) still turns it while it is over the case
      try {
        e.currentTarget.setPointerCapture?.(e.pointerId);
      } catch {
        /* nothing to hold */
      }
      return;
    }
    draw(f.y + dx * TURN_PER_PX, f.tilt ? Math.max(-TILT_MAX, Math.min(TILT_MAX, CASE_REST.x - dy * TILT_PER_PX)) : CASE_REST.x);
  };
  // The case's sticker is lettered in the ink of the card inside it: a collab word's own look's
  // (lib/collabLook.ts), in place of its rarity's.
  const mine = useCollabLook(word.word);
  const look = mine ? collabCardLook(mine) : CARD_LOOKS[word.tier];
  const W = word.word;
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
  const sticker = <Sticker since={since} code={W} />;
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
      {/* the back has no label: the front's sticker shows through the clear plastic, mirrored */}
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
      style={{ "--cc-ink": look.ink } as CSSProperties}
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
        {face(true, seen ? <CardBack word={word} /> : null)}
        {/* the side, between the two faces: four straight runs, and the corners in chords */}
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
          {/* the sticker with no day on it: no word has gone into this case */}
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
