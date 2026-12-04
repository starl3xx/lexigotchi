import type { CSSProperties, Ref } from "react";
import { MARK_BOX, SHADE_FROM, markHairline, markStroke } from "@/lib/engravedMark";
import { canMove, hoverVia, type IconPlace } from "@/lib/iconMotion";
import {
  GAME_ICON_COLORS as C,
  GAME_ICON_DARK_COLORS as D,
  type GameIconName,
  type GameIconSurface,
} from "@/lib/gameIcons";

const DARK_DROP_SHADOW = "drop-shadow(0 1px 1.2px rgba(7, 12, 18, 0.68))";
/** The front coin of `coins` is the $WORD coin drawn at this scale; its lines are divided by it to keep their weight. */
const COIN_FRONT = 0.774;

/** Exact 13-vertex Söhne Fett "W" glyph outline extracted from public/fonts/soehne-fett.ttf, optically centered in 24 × 24. */
const SOHNE_W_PATH = "M11.1 7.94L12.96 7.94L14.13 12.88L15.29 7.94L17.6 7.94L15.41 16.26L13.23 16.26L12 11.35L10.77 16.26L8.59 16.26L6.4 7.94L8.77 7.94L9.94 12.88Z";

/**
 * A light's glow (the pot's shine, the press's warm bed, the lit lamp's pool): the lamp's own amber
 * in two steps, a wide faint one and a tighter one, so it reads as warm light by day and at night.
 * The amber counts as gold, so it never adds an accent.
 */
function AmberGlow({
  fill,
  d,
  ellipse,
  className,
}: {
  fill: string;
  d?: string;
  ellipse?: { cx: number; cy: number; rx: number; ry: number };
  /** A motion group's name for both pools (the press's bed warms as the head lands). */
  className?: string;
}) {
  if (ellipse) {
    return (
      <>
        <ellipse {...ellipse} fill={fill} opacity={0.16} stroke="none" />
        <ellipse {...ellipse} rx={+(ellipse.rx * 0.7).toFixed(2)} ry={+(ellipse.ry * 0.7).toFixed(2)} fill={fill} opacity={0.18} stroke="none" />
      </>
    );
  }
  return (
    <>
      <path className={className} d={d} fill={fill} opacity={0.16} stroke="none" />
      <path
        className={className}
        d={d}
        fill={fill}
        opacity={0.16}
        stroke="none"
        transform="translate(12 24) scale(0.72 0.82) translate(-12 -24)"
      />
    </>
  );
}

/**
 * Lexigotchi's bespoke spot-color game-object icons (Parts 5 & 6 + Lamplight Tabletop 1A/2A/3A).
 *
 * - Draws in the same 24 × 24 box and stroke grammar as `EngravedMark` (no clipPath, no id, no
 *   gradient, no `<filter>` element, no `<text>`, server-safe for SSR and OG pictures).
 * - On dark surfaces (`surface="dark"` or Night Table via `--gi-*` CSS variables), icons render as
 *   physical lamp-lit tabletop objects: deep espresso-midnight outlines (`#0d161e`) on filled bodies
 *   (no bright cream halation), dedicated brushed brass-linen `wire` (`#b6ab94`) for bare un-backed
 *   linework (handles, strings, rails, stems, sparkles), distinct ivory paper vs. walnut wood fills,
 *   and dark-calibrated semantic accents.
 * - On light surfaces (`surface="light"`, cream active pills, bright buttons, and physical cards),
 *   icons always render in full Daylight palette (`3A`).
 * - A secondary line (a sparkle, a z, a dash, a glint, a shade line) is a hairline (`fine`) or a
 *   share of the outline, never a fixed width, so it stays lighter than the outline at every size
 *   (starl3xx, 2026-12-04, the icon review's C2). At most two accent hues (`lib/gameIcons`).
 * - Motion (decisions.md #123; `lib/iconMotion`, `styles/icon-motion.css`): each moving part is a
 *   named group (`gi-*`), and a part that shows only in a moment sits at opacity 0. The resting
 *   drawing is the same with or without the groups, so pictures and stickers never change.
 *   `place` lands as `data-gi-place` only where a moment can read (18 px and up, not muted).
 */
export function GameIcon({
  name,
  size = 20,
  surface,
  muted = false,
  className = "",
  place,
  loop = false,
  ref,
}: {
  name: GameIconName;
  size?: number;
  surface?: GameIconSurface;
  muted?: boolean;
  className?: string;
  /**
   * Where the icon sits (`lib/iconMotion`: nav, button, tile, badge, row, picture), which decides
   * what may start its moment. No place: it stays still (inline icons, pictures, server pages).
   */
  place?: IconPlace;
  /** The one loop the game allows: an asleep face's z on a status mark (decisions.md #123). */
  loop?: boolean;
  /** The `<svg>`, for `MomentIcon`'s player. */
  ref?: Ref<SVGSVGElement>;
}) {
  const shade = size >= SHADE_FROM;
  const sw = markStroke(size);
  const fine = markHairline(size);
  const dark = surface === "dark";
  const light = surface === "light";

  // Explicit `surface="light" | "dark"` pins literal hexes (SSR/OG-safe and exact on active pills).
  // When `surface` is omitted, tokens cascade via `--gi-*` CSS variables so icons auto-adapt to
  // Night Table and reset back to full Daylight on cream/physical-card surfaces (3A).
  const tok = (cssVar: string, lightHex: string, darkHex: string) =>
    dark ? darkHex : light ? lightHex : `var(${cssVar}, ${lightHex})`;

  const outline = tok("--gi-outline", C.ink, D.outline);
  const wire = tok("--gi-wire", C.ink, D.wire);
  const inner = tok("--gi-inner", C.ink, D.inner);
  const paper = tok("--gi-paper", C.card, D.paper);
  const tile = tok("--gi-tile", C.tile, D.tile);
  const cardPage = tok("--gi-card-page", C.card, D.cardPage);
  const stone = tok("--gi-stone", C.stone, D.stone);
  const mutedFill = tok("--gi-muted", C.mutedFill, D.mutedFill);
  const wood = muted ? stone : tok("--gi-wood", C.wood, D.wood);
  const gold = muted ? mutedFill : tok("--gi-gold", C.gold, D.gold);
  const goldGlint = tok("--gi-gold-glint", C.goldGlint, D.goldGlint);
  const silver = muted ? mutedFill : tok("--gi-silver", C.silver, D.silver);
  const silverGlint = tok("--gi-silver-glint", C.silverGlint, D.silverGlint);
  const teal = muted ? mutedFill : tok("--gi-teal", C.teal, D.teal);
  const candy = muted ? mutedFill : tok("--gi-candy", C.candy, D.candy);
  const sky = muted ? mutedFill : tok("--gi-sky", C.sky, D.sky);
  const white = tok("--gi-white", C.white, D.white);
  const hole = tok("--gi-hole", C.paper, D.hole);
  const lampShade = tok("--gi-lamp-shade", C.lampShade, D.lampShade);
  const lampLit = tok("--gi-lamp-lit", C.lampLit, D.lampLit);
  const stallStripe = tok("--gi-stall-stripe", C.paper, D.stallStripe);
  // An empty heart: paper by day, the muted fill at night, where a cream heart would read as filled.
  const wishOff = tok("--gi-wish-off", C.card, D.mutedFill);
  const filter = dark ? DARK_DROP_SHADOW : light ? undefined : "var(--gi-shadow, none)";
  // Live: it names a place and can move there (18 px and up, not muted). Only a live icon carries
  // the parts that show during a moment, so every other icon's markup is the resting drawing alone.
  const live = Boolean(place) && canMove(size, muted);

  return (
    <svg
      ref={ref}
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${MARK_BOX} ${MARK_BOX}`}
      width={size}
      height={size}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-game-icon={name}
      data-gi-place={live ? place : undefined}
      data-gi-hover={live ? hoverVia(place, size) : undefined}
      data-gi-loop={live && loop && name === "asleep" ? "" : undefined}
      style={{ flex: "none", opacity: muted ? 0.55 : undefined, filter }}
      className={className}
    >
      {name === "pot" && (
        <>
          {!muted && <AmberGlow fill={lampLit} ellipse={{ cx: 12, cy: 6.2, rx: 7.2, ry: 4.4 }} />}
          {live && (
            <g className="gi-drop" opacity={0}>
              <ellipse cx="12" cy="6.6" rx="2.7" ry="1.65" fill={gold} stroke={outline} strokeWidth={sw * 0.82} />
              <ellipse cx="11.8" cy="6.3" rx="1.35" ry="0.58" fill={goldGlint} stroke="none" />
            </g>
          )}
          <g className="gi-coin-a">
            <ellipse cx="9.4" cy="7.4" rx="2.7" ry="1.65" fill={gold} stroke={outline} strokeWidth={sw * 0.82} />
            {!muted && <ellipse cx="9.2" cy="7.1" rx="1.35" ry="0.58" fill={goldGlint} stroke="none" />}
          </g>
          <g className="gi-coin-b">
            <ellipse cx="14.4" cy="6.5" rx="2.8" ry="1.7" fill={gold} stroke={outline} strokeWidth={sw * 0.82} />
            {!muted && <ellipse cx="14.2" cy="6.2" rx="1.45" ry="0.6" fill={goldGlint} stroke="none" />}
          </g>
          <g className="gi-body">
            <path d="M5.6 10.2C2.9 13.5 3.6 19.6 8 21.5h8c4.4-1.9 5.1-8 2.4-11.3z" fill={wood} stroke={outline} strokeWidth={sw} />
            <rect x="4.5" y="8.2" width="15" height="2.8" rx="1.4" fill={wood} stroke={outline} strokeWidth={sw} />
            {shade && (
              <path
                d="M15.4 13.3c1.1 1.9 1.1 4.2 0 5.9M17.2 13c.9 1.7 1 3.8 .3 5.4"
                stroke={inner}
                strokeWidth={fine}
                opacity={0.48}
              />
            )}
          </g>
          <g className="gi-spark-a">
            <path className="gi-mark" d="M18.4 1.5v3.8M16.9 3.4h3.0" stroke={wire} strokeWidth={fine} />
          </g>
          {shade && (
            <g className="gi-spark-b">
              <path className="gi-mark" d="M6.4 2.7v2.4M5.4 3.9h2.0" stroke={wire} strokeWidth={fine} />
            </g>
          )}
        </>
      )}

      {name === "awake" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={tile} stroke={outline} strokeWidth={sw} />
          <g className="gi-eye-l">
            <circle cx="9.1" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
            <circle cx="9.8" cy="7.7" r="1.25" fill={inner} stroke="none" />
          </g>
          <g className="gi-eye-r">
            <circle cx="14.9" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
            <circle cx="15.6" cy="7.7" r="1.25" fill={inner} stroke="none" />
          </g>
          <path d="M9.1 15.6c1.3 1.8 4.5 1.8 5.8 0" stroke={inner} strokeWidth={sw * 0.92} />
        </>
      )}

      {name === "sleepy" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={tile} stroke={outline} strokeWidth={sw} />
          <g className="gi-eye-l">
            <circle cx="9.1" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
          </g>
          <g className="gi-eye-r">
            <circle cx="14.9" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
          </g>
          <g className="gi-lid">
            <path d="M6.2 6.8a3 3 0 0 1 5.8 0z" fill={tile} stroke={outline} strokeWidth={sw * 0.78} />
          </g>
          <g className="gi-lid">
            <path d="M12 6.8a3 3 0 0 1 5.8 0z" fill={tile} stroke={outline} strokeWidth={sw * 0.78} />
          </g>
          <g className="gi-eye-l">
            <circle cx="9.3" cy="8.6" r="1.05" fill={inner} stroke="none" />
          </g>
          <g className="gi-eye-r">
            <circle cx="15.1" cy="8.6" r="1.05" fill={inner} stroke="none" />
          </g>
          <path d="M9.5 16.4h5" stroke={inner} strokeWidth={sw * 0.92} />
        </>
      )}

      {name === "asleep" && (
        <>
          <g className="gi-rock">
            <rect x="4" y="7.2" width="16" height="14" rx="3" fill={stone} stroke={outline} strokeWidth={sw} />
            <circle cx="9.1" cy="7.3" r="3" fill={tile} stroke={outline} strokeWidth={sw * 0.88} />
            <circle cx="14.9" cy="7.3" r="3" fill={tile} stroke={outline} strokeWidth={sw * 0.88} />
            <path d="M7.3 8c.6.9 3 .9 3.6 0M13.1 8c.6.9 3 .9 3.6 0" stroke={inner} strokeWidth={sw * 0.85} />
            <path d="M9.3 17.3c1.2-1.2 4.2-1.2 5.4 0" stroke={inner} strokeWidth={sw * 0.92} />
          </g>
          {/* The z is drawn from 20 px; under that the moment is the rock and the second z. */}
          {shade && (
            <g className="gi-z">
              <path className="gi-mark" d="M18.3 2.4h2.7l-2.7 3h2.7" stroke={wire} strokeWidth={fine} />
            </g>
          )}
          {live && (
            <g className="gi-z2" opacity={0}>
              <path className="gi-mark" d="M16.2 5.6h1.8l-1.8 2h1.8" stroke={wire} strokeWidth={fine} />
            </g>
          )}
        </>
      )}

      {name === "wake" && (
        <>
          {live && (
            <g className="gi-ring" opacity={0}>
              <path className="gi-mark" d="M3.4 4.4a4 4 0 0 1 1.6-1.9M20.6 4.4a4 4 0 0 0-1.6-1.9" stroke={wire} strokeWidth={fine} />
            </g>
          )}
          <g className="gi-clock">
            <path d="M12 6.2V3.8M10.4 3.8h3.2M7.8 19.3l-1.8 2.2M16.2 19.3l1.8 2.2" stroke={wire} strokeWidth={sw} />
            <g className="gi-bell-l">
              <path d="M4.2 8.2a3.3 3.3 0 0 1 4.7-4.5l.8.8-4.7 4.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.88} />
            </g>
            <g className="gi-bell-r">
              <path d="M19.8 8.2a3.3 3.3 0 0 0-4.7-4.5l-.8.8 4.7 4.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.88} />
            </g>
            <circle cx="12" cy="13.4" r="7.1" fill={paper} stroke={outline} strokeWidth={sw} />
            {shade && (
              <path d="M13.6 18.6l3.9-3.9M11.2 19.1l6.2-6.2" stroke={inner} strokeWidth={fine} opacity={0.4} />
            )}
            <path d="M12 9.4v4.1l2.8 1.6" stroke={inner} strokeWidth={sw} />
            <circle cx="12" cy="13.5" r="1" fill={inner} stroke="none" />
          </g>
        </>
      )}

      {name === "wordCoin" && (
        <g className="gi-coin">
          <circle cx="12" cy="12" r="9.3" fill={silver} stroke={outline} strokeWidth={sw} />
          {!muted && (
            <g className="gi-glint">
              <path d="M5.6 9.2A7.2 7.2 0 0 1 14.8 5.2" stroke={silverGlint} strokeWidth={sw * 0.833} opacity={0.85} />
            </g>
          )}
          {shade && (
            <circle
              cx="12"
              cy="12"
              r="7.2"
              stroke={inner}
              strokeWidth={fine}
              strokeDasharray="0.2 1.6"
              opacity={0.45}
            />
          )}
          <path d={SOHNE_W_PATH} fill={inner} stroke="none" />
        </g>
      )}

      {name === "cardFace" && (
        <>
          <rect x="2.4" y="5.2" width="19.2" height="13.6" rx="2.3" fill={paper} stroke="none" />
          <path d="M15.2 5.2H19.3A2.3 2.3 0 0 1 21.6 7.5V16.5A2.3 2.3 0 0 1 19.3 18.8H9.2Z" fill={sky} stroke="none" />
          <path d="M15.2 5.2L9.2 18.8" stroke={inner} strokeWidth={sw * 0.78} />
          {shade && (
            <path d="M16.6 17.6l3.7-3.7M14.1 17.7l6.1-6.1" stroke={inner} strokeWidth={fine} opacity={0.28} />
          )}
          <rect x="2.4" y="5.2" width="19.2" height="13.6" rx="2.3" stroke={outline} strokeWidth={sw} />
          <g className="gi-t gi-t1">
            <rect x="5.4" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
          </g>
          <g className="gi-t gi-t2">
            <rect x="10.15" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
          </g>
          <g className="gi-t gi-t3">
            <rect x="14.9" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
          </g>
        </>
      )}

      {name === "today" && (
        <>
          <path d="M5.2 10.6L12 5.2l6.8 5.4v10.4H5.2z" fill={paper} stroke={outline} strokeWidth={sw} />
          <g className="gi-roof">
            <path
              d="M2.4 11.4a1.15 1.15 0 0 1 .1-1.65L11.1 3.3a1.4 1.4 0 0 1 1.8 0l8.6 6.45a1.15 1.15 0 0 1 .1 1.65l-1.1 1.15a1 1 0 0 1-1.4.1L12 7.1l-7.1 5.55a1 1 0 0 1-1.4-.1z"
              fill={teal}
              stroke={outline}
              strokeWidth={sw * 0.92}
            />
          </g>
          <path d="M9.3 21v-5.3a2.7 2.7 0 0 1 5.4 0V21z" fill={wood} stroke={inner} strokeWidth={sw * 0.88} />
          {shade && <circle cx="13.1" cy="18.1" r="0.62" fill={inner} stroke="none" />}
          <path d="M3.6 21h16.8" stroke={wire} strokeWidth={sw} />
        </>
      )}

      {name === "collection" && (
        <>
          <g className="gi-c1">
            <g transform="rotate(-17 11 19)">
              <rect x="5.4" y="5.4" width="9.8" height="13.4" rx="1.8" fill={wood} stroke={outline} strokeWidth={sw * 0.92} />
            </g>
          </g>
          <g className="gi-c2">
            <g transform="rotate(-1 12 19)">
              <rect x="7.1" y="4.4" width="9.8" height="13.4" rx="1.8" fill={sky} stroke={outline} strokeWidth={sw * 0.92} />
            </g>
          </g>
          <g className="gi-c3">
            <g transform="rotate(14 13 19)">
              <rect x="8.6" y="5.6" width="9.8" height="13.4" rx="1.8" fill={paper} stroke={outline} strokeWidth={sw * 0.95} />
              {shade && <path d="M11 10h5M11 12.8h5M11 15.6h3.2" stroke={inner} strokeWidth={fine} opacity={0.6} />}
            </g>
          </g>
        </>
      )}

      {name === "pack" && (
        <>
          <rect x="2.7" y="4.5" width="18.6" height="15" rx="3.1" fill={paper} stroke={outline} strokeWidth={sw} />
          {/* The opening (A4): the flap folds up, a letter peeks out of the pocket, and it closes again. */}
          {live && (
            <>
              <g className="gi-open" opacity={0}>
                <path d="M3.4 5.6L12 0.4l8.6 5.2z" fill={paper} stroke={outline} strokeWidth={sw * 0.92} />
              </g>
              <g className="gi-peek" opacity={0}>
                <rect x="8.4" y="6" width="7.2" height="7.6" rx="1.6" fill={sky} stroke={outline} strokeWidth={sw * 0.88} />
                <circle cx="10.7" cy="8.7" r="0.75" fill={inner} stroke="none" />
                <circle cx="13.3" cy="8.7" r="0.75" fill={inner} stroke="none" />
              </g>
              <g className="gi-pocket" opacity={0}>
                <path d="M2.7 9.4V16.4a3.1 3.1 0 0 0 3.1 3.1h12.4a3.1 3.1 0 0 0 3.1-3.1V9.4z" fill={paper} stroke="none" />
                <path d="M2.7 9.4V16.4a3.1 3.1 0 0 0 3.1 3.1h12.4a3.1 3.1 0 0 0 3.1-3.1V9.4" stroke={outline} strokeWidth={sw} />
                <path d="M2.9 9.4h18.2" stroke={inner} strokeWidth={sw * 0.7} opacity={0.55} />
              </g>
            </>
          )}
          <g className="gi-flap">
            <path d="M3.6 6.2L12 12.4l8.4-6.2" stroke={inner} strokeWidth={sw * 0.92} />
          </g>
          <g className="gi-seal">
            <circle cx="12" cy="12.4" r="3.1" fill={candy} stroke={inner} strokeWidth={sw * 0.85} />
            <path d="M12 10.6l1.3 1.8-1.3 1.8-1.3-1.8z" fill={paper} stroke="none" />
          </g>
        </>
      )}

      {name === "spell" && (
        <>
          <g className="gi-t gi-t1">
            <rect x="2.1" y="8.2" width="6.6" height="7.2" rx="1.5" fill={tile} stroke={outline} strokeWidth={sw * 0.9} />
          </g>
          <g className="gi-t gi-t2">
            <rect x="8.7" y="6.6" width="6.6" height="7.2" rx="1.5" fill={sky} stroke={outline} strokeWidth={sw * 0.9} />
          </g>
          <g className="gi-t gi-t3">
            <rect x="15.3" y="8.2" width="6.6" height="7.2" rx="1.5" fill={tile} stroke={outline} strokeWidth={sw * 0.9} />
          </g>
          <path d="M2.4 18.6h19.2" stroke={wire} strokeWidth={sw * 0.9} />
          {shade && <path d="M4.2 20.6h15.6" stroke={wire} strokeWidth={fine} opacity={0.55} />}
        </>
      )}

      {name === "leaderboard" && (
        <>
          <g className="gi-b gi-b2">
            <rect x="3" y="12.5" width="5.8" height="7.9" rx="1" fill={paper} stroke={outline} strokeWidth={sw * 0.92} />
          </g>
          <g className="gi-b gi-b1">
            <rect x="9.1" y="6.8" width="5.8" height="13.6" rx="1" fill={gold} stroke={outline} strokeWidth={sw * 0.92} />
            {shade && <path d="M12 9.4v3" stroke={inner} strokeWidth={sw * 0.703} />}
          </g>
          <g className="gi-b gi-b3">
            <rect x="15.2" y="14.5" width="5.8" height="5.9" rx="1" fill={paper} stroke={outline} strokeWidth={sw * 0.92} />
          </g>
        </>
      )}

      {name === "dictionary" && (
        <g className="gi-book">
          <path d="M5 19.2a2 2 0 0 1 2-2h12.1v4H7a2 2 0 0 1-2-2z" fill={cardPage} stroke="none" />
          {shade && <path d="M7.6 19.3h10.8" stroke={inner} strokeWidth={fine} opacity={0.55} />}
          <path d="M19.1 17.2v4M19.8 21.2H7a2 2 0 0 1-2-2" stroke={outline} strokeWidth={sw} />
          <path
            d="M5 19.2V4.8a2 2 0 0 1 2-2h11.6a1.2 1.2 0 0 1 1.2 1.2v13.2H7a2 2 0 0 0-2 2z"
            fill={candy}
            stroke={outline}
            strokeWidth={sw}
          />
          <path d="M8.3 3.2v13.8" stroke={inner} strokeWidth={sw * 0.72} opacity={0.5} />
          <rect
            x="10.6"
            y="6"
            width="6.6"
            height="4.6"
            rx="0.9"
            fill={cardPage}
            stroke={inner}
            strokeWidth={sw * 0.78}
          />
          {shade && <path d="M12.1 8.3h3.6" stroke={inner} strokeWidth={fine} opacity={0.75} />}
        </g>
      )}

      {name === "market" && (
        <g className="gi-tag">
          <path d="M12 1.8v4" stroke={wire} strokeWidth={sw * 0.9} />
          <g transform="rotate(-6 12 13)">
            <path
              d="M6.8 5.8h10.4a2 2 0 0 1 2 2v11.4a2 2 0 0 1-2 2H6.8a2 2 0 0 1-2-2V7.8a2 2 0 0 1 2-2z"
              fill={paper}
              stroke={outline}
              strokeWidth={sw}
            />
            <circle cx="12" cy="8.9" r="1.3" fill={hole} stroke={inner} strokeWidth={sw * 0.8} />
            {shade && <path d="M8.6 13.4h6.8M8.6 16.4h6.8" stroke={inner} strokeWidth={fine} opacity={0.7} />}
          </g>
        </g>
      )}

      {name === "shop" && (
        <g className="gi-bag">
          <path d="M8.8 7.8V5.8a3.2 3.2 0 0 1 6.4 0v2" stroke={wire} strokeWidth={sw} />
          <path
            d="M5.4 7.8h13.2l1.1 12.1a1.5 1.5 0 0 1-1.5 1.6H5.8a1.5 1.5 0 0 1-1.5-1.6z"
            fill={paper}
            stroke={outline}
            strokeWidth={sw}
          />
          <circle cx="8.8" cy="10.1" r="0.72" fill={inner} stroke="none" />
          <circle cx="15.2" cy="10.1" r="0.72" fill={inner} stroke="none" />
          <g className="gi-star">
            <path
              d="M12 12.1l1.05 2.15 2.15 1.05-2.15 1.05L12 18.5l-1.05-2.15L8.8 15.3l2.15-1.05z"
              fill={candy}
              stroke={inner}
              strokeWidth={sw * 0.72}
            />
          </g>
          {shade && <path d="M16.9 11.4l.7 8.1" stroke={inner} strokeWidth={fine} opacity={0.4} />}
        </g>
      )}

      {name === "letterpress" && (
        <>
          {!muted && <AmberGlow fill={lampLit} d="M5.2 14.2h13.6l1.4 7.2H3.8z" className="gi-glow-in" />}
          <g className="gi-head">
            <path
              d="M9.8 6.4a2.2 2.2 0 1 1 4.4 0c0 1.4-.9 2.3-.9 3.6h-2.6c0-1.3-.9-2.2-.9-3.6z"
              fill={wood}
              stroke={outline}
              strokeWidth={sw}
            />
            <rect x="5.4" y="10" width="13.2" height="3.8" rx="1.3" fill={stone} stroke={outline} strokeWidth={sw} />
          </g>
          <g className="gi-plate">
            <rect x="6.8" y="15.8" width="10.4" height="5.4" rx="1.4" fill={gold} stroke={outline} strokeWidth={sw} />
            {!muted && <path d="M8.4 16.6h2.8l-1.8 3.8H6.8z" fill={goldGlint} opacity={0.55} stroke="none" />}
            {shade && <path d="M9.2 18.5h5.6" stroke={inner} strokeWidth={fine} opacity={0.65} />}
          </g>
          <g className="gi-dash">
            <path className="gi-mark" d="M4.2 6.8h1.8M18 6.8h1.8" stroke={wire} strokeWidth={fine} />
          </g>
        </>
      )}

      {name === "roll" && (
        <>
          <rect x="3.5" y="3.5" width="17" height="17" rx="3.6" fill={paper} stroke={outline} strokeWidth={sw} />
          <circle cx="8.2" cy="8.2" r="1.35" fill={inner} stroke="none" />
          <circle cx="15.8" cy="8.2" r="1.35" fill={inner} stroke="none" />
          <circle cx="12" cy="12" r="1.35" fill={inner} stroke="none" />
          <circle cx="8.2" cy="15.8" r="1.35" fill={inner} stroke="none" />
          <circle cx="15.8" cy="15.8" r="1.35" fill={inner} stroke="none" />
        </>
      )}

      {name === "bounty" && (
        <>
          <g className="gi-tails">
            <path d="M8.6 14.6L6.4 21.4l3.4-1.6 2.2 2 2.2-2 3.4 1.6-2.2-6.8" fill={teal} stroke={outline} strokeWidth={sw} />
          </g>
          <circle cx="12" cy="9.4" r="6.6" fill={teal} stroke={outline} strokeWidth={sw} />
          <circle cx="12" cy="9.4" r="3.5" fill={paper} stroke={inner} strokeWidth={sw * 0.85} />
        </>
      )}

      {name === "cardCase" && (
        <>
          <rect x="4.8" y="2.4" width="14.4" height="19.2" rx="2.2" fill={sky} stroke={outline} strokeWidth={sw} />
          <rect x="7.4" y="4.7" width="9.2" height="3.2" rx="0.8" fill={paper} stroke={inner} strokeWidth={sw * 0.72} />
          <g className="gi-card">
            <rect x="7.4" y="9.8" width="9.2" height="9.2" rx="1.2" fill={tile} stroke={inner} strokeWidth={sw * 0.78} />
          </g>
          <g className="gi-glass">
            <path className="gi-gleam-a" d="M5.7 13.8L14.2 3.3h3.2L5.7 17.5z" fill={white} opacity={0.34} stroke="none" />
            <path className="gi-gleam-b" d="M10.4 20.7l7.9-9.8v2.5l-5.9 7.3z" fill={white} opacity={0.22} stroke="none" />
          </g>
        </>
      )}

      {name === "gift" && (
        <>
          <rect x="4.4" y="10.2" width="15.2" height="10.6" rx="1.6" fill={paper} stroke={outline} strokeWidth={sw} />
          {/* A live gift's ribbon is two pieces, so the lid can lift its own; at rest it is one line. */}
          {live && <path d="M12 10.2v10.6" stroke={inner} strokeWidth={sw * 0.92} />}
          <g className="gi-lid">
            <rect x="3.2" y="7" width="17.6" height="3.6" rx="1.1" fill={candy} stroke={outline} strokeWidth={sw * 0.92} />
            <path d={live ? "M12 7v3.6" : "M12 7v13.8"} stroke={inner} strokeWidth={sw * 0.92} />
            <g className="gi-bow">
              <path d="M12 7C10.5 3.6 7.3 3.6 7.3 5.5c0 1.4 2.1 1.5 4.7 1.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.82} />
              <path d="M12 7c1.5-3.4 4.7-3.4 4.7-1.5 0 1.4-2.1 1.5-4.7 1.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.82} />
            </g>
          </g>
        </>
      )}

      {(name === "lamp" || name === "lampLit") && (
        <>
          {/* A live lamp carries the glow and the band even when off (hidden), so lighting up fades them in (A1). */}
          {(name === "lampLit" || live) && !muted && (
            <g className="gi-glow" opacity={name === "lampLit" ? undefined : 0}>
              <AmberGlow fill={lampLit} d="M5.8 13.1h12.4l2.1 6.7H3.7z" />
            </g>
          )}
          <path d="M12 13v4.4M12 3.2v1.4" stroke={wire} strokeWidth={sw * 0.92} />
          <path
            className="gi-shade"
            d="M7.2 4.6h9.6l2.7 8.4H4.5z"
            fill={name === "lampLit" ? lampLit : lampShade}
            // The flicker steps between the lamp's own two colors, whichever surface pins them.
            style={live ? ({ "--gi-off": lampShade, "--gi-on": lampLit } as CSSProperties) : undefined}
            stroke={outline}
            strokeWidth={sw}
          />
          {(name === "lampLit" || live) && !muted && (
            <path
              className="gi-band"
              d="M6.4 10.6h11.2l.5 1.5H5.9z"
              fill={goldGlint}
              opacity={name === "lampLit" ? 0.65 : 0}
              stroke="none"
            />
          )}
          {shade && (
            <path
              d="M9.6 5L8.6 12.6M12 4.9v7.7M14.4 5l1 7.6"
              stroke={inner}
              strokeWidth={fine}
              opacity={0.42}
            />
          )}
          <path
            d="M7.5 20.5h9v-1.1c0-1.5-1.8-2.4-4.5-2.4s-4.5.9-4.5 2.4z"
            fill={gold}
            stroke={outline}
            strokeWidth={sw * 0.88}
          />
        </>
      )}

      {name === "rulesCard" && (
        <g className="gi-cardr">
          <rect x="4.5" y="3.5" width="15" height="17" rx="2.6" fill={paper} stroke={outline} strokeWidth={sw} />
          <rect x="5.4" y="4.4" width="13.2" height="2.6" rx="0.9" fill={gold} stroke="none" />
          <path d="M4.5 7.5h15" stroke={outline} strokeWidth={sw * 0.85} />
          <g className="gi-dot">
            <circle cx="8.2" cy="11.5" r="1.25" fill={teal} stroke="none" />
          </g>
          <path className="gi-lines" d="M11 11.5h5.2M8 15h8.2M8 17.7h5.6" stroke={inner} strokeWidth={sw * 0.82} />
          {/* The rules write in (B14): the three lines draw themselves, then the drawn lines take over. */}
          {live && (
            <g className="gi-write" opacity={0}>
              <path className="gi-l1" pathLength={1} d="M11 11.5h5.2" stroke={inner} strokeWidth={sw * 0.82} />
              <path className="gi-l2" pathLength={1} d="M8 15h8.2" stroke={inner} strokeWidth={sw * 0.82} />
              <path className="gi-l3" pathLength={1} d="M8 17.7h5.6" stroke={inner} strokeWidth={sw * 0.82} />
            </g>
          )}
        </g>
      )}

      {name === "docs" && (
        <>
          <path d="M5.2 19.2a2 2 0 0 1 2-2h11.6v3.8H7.2a2 2 0 0 1-2-1.8z" fill={cardPage} stroke="none" />
          <path d="M18.8 17.2v3.8M19.4 21H7.2a2 2 0 0 1-2-1.8" stroke={outline} strokeWidth={sw} />
          <path
            d="M5.2 19.2V4.8a2 2 0 0 1 2-2h11.2a1.2 1.2 0 0 1 1.2 1.2v13.2H7.2a2 2 0 0 0-2 2z"
            fill={sky}
            stroke={outline}
            strokeWidth={sw}
          />
          <path d="M8.4 3.2v13.8" stroke={inner} strokeWidth={sw * 0.72} opacity={0.45} />
          <g className="gi-ribbon">
            <path
              d="M12.2 2.8h4.2v7.4l-2.1-1.7-2.1 1.7z"
              fill={gold}
              stroke={outline}
              strokeWidth={sw * 0.78}
            />
          </g>
        </>
      )}

      {name === "stall" && (
        <>
          <path d="M4.8 11.2v8.6h14.4v-8.6" fill={paper} stroke={outline} strokeWidth={sw} />
          <path d="M3.2 19.8h17.6" stroke={wire} strokeWidth={sw} />
          <rect x="9.3" y="14.6" width="5.4" height="5.2" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.82} />
          <g className="gi-awning">
            <path d="M3.6 9.6L5.3 4.2h13.4l1.7 5.4z" fill={candy} stroke={outline} strokeWidth={sw} />
            <path d="M9.4 4.4l-.5 5.2M14.6 4.4l.5 5.2" stroke={stallStripe} strokeWidth={sw * 0.92} />
            <g className="gi-valance">
              <path
                d="M3.6 9.6c0 1.4 1.2 2.3 2.7 2.3 1.3 0 2.4-.8 2.6-2 .3 1.2 1.4 2 2.8 2h.6c1.4 0 2.5-.8 2.8-2 .2 1.2 1.3 2 2.6 2 1.5 0 2.7-.9 2.7-2.3"
                fill={tile}
                stroke={outline}
                strokeWidth={sw * 0.9}
              />
            </g>
          </g>
          {shade && <path d="M6.8 14.5h1.2M16 14.5h1.2" stroke={inner} strokeWidth={fine} opacity={0.5} />}
        </>
      )}

      {/* The face of a word that is not in play (not staked, or for sale): awake, eyes turned away. */}
      {name === "idle" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={tile} stroke={outline} strokeWidth={sw} />
          <g className="gi-eye-l">
            <circle cx="9.1" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
            <circle cx="8.2" cy="8.4" r="1.25" fill={inner} stroke="none" />
          </g>
          <g className="gi-eye-r">
            <circle cx="14.9" cy="7.3" r="3" fill={white} stroke={outline} strokeWidth={sw * 0.88} />
            <circle cx="14" cy="8.4" r="1.25" fill={inner} stroke="none" />
          </g>
          <path d="M10.2 16.2h3.6" stroke={inner} strokeWidth={sw * 0.92} />
        </>
      )}

      {/* The wishlist's heart: candy, because a wish leads to a buy. `wish` is the empty heart. */}
      {(name === "wish" || name === "wishOn") && (
        <>
          {live && (
            <g className="gi-pop" opacity={0}>
              <path className="gi-mark" d="M12 1.6v1.8M6.2 3.4l1.1 1.3M17.8 3.4l-1.1 1.3" stroke={wire} strokeWidth={fine} />
            </g>
          )}
          <g className="gi-heart">
            <path
              d="M12 20.4C7.2 17 3.4 13.8 3.4 9.5 3.4 6.9 5.4 4.9 8 4.9c1.7 0 3.1.9 4 2.2.9-1.3 2.3-2.2 4-2.2 2.6 0 4.6 2 4.6 4.6 0 4.3-3.8 7.5-8.6 10.9z"
              fill={name === "wishOn" ? candy : wishOff}
              stroke={outline}
              strokeWidth={sw}
            />
            {name === "wishOn" && !muted && <path d="M6 9.4a2.3 2.3 0 0 1 1.9-2.2" stroke={white} strokeWidth={sw * 0.68} opacity={0.6} />}
            {name === "wishOn" && shade && <path d="M15.2 15.1l2.6-2.6M13.4 17.2l3.4-3.4" stroke={inner} strokeWidth={fine} opacity={0.42} />}
          </g>
        </>
      )}

      {/* $WORD burned: a candy flame with a paper core. */}
      {name === "burn" && (
        <g className="gi-flame">
          <path
            d="M12 21.4c-3.8 0-6.5-2.6-6.5-6.2 0-3.1 1.9-5 3.4-7.1.5 1.4 1.2 2.3 2.2 2.7-.3-2.9.9-5.6 3.1-7.6.3 3 1.5 4.5 2.8 6.3.9 1.3 1.5 2.9 1.5 4.9 0 4.3-2.9 7-6.5 7z"
            fill={candy}
            stroke={outline}
            strokeWidth={sw}
          />
          <g className="gi-core">
            <path d="M12 19.7c-1.7 0-2.9-1.2-2.9-2.8 0-1.5 1-2.5 1.9-3.6.3.9.7 1.4 1.3 1.6 0-1.2.5-2.2 1.3-2.9.4 1.4 1.3 2.3 1.3 4.1 0 2.1-1.2 3.6-2.9 3.6z" fill={paper} stroke="none" />
          </g>
          {shade && <path d="M15.4 17.6l1.6-1.6" stroke={inner} strokeWidth={fine} opacity={0.42} />}
        </g>
      )}

      {/* $WORD reaching the player (earnings, a payday, a sale): the coin itself at 77%, a second behind it. */}
      {name === "coins" && (
        <>
          <g className="gi-back">
            <circle cx="14.6" cy="9.3" r="6.6" fill={silver} stroke={outline} strokeWidth={sw} />
            {shade && <circle cx="14.6" cy="9.3" r="5" stroke={inner} strokeWidth={fine} strokeDasharray="0.2 1.5" opacity={0.45} />}
          </g>
          <g className="gi-front">
            <g transform={`translate(9.6 14.4) scale(${COIN_FRONT}) translate(-12 -12)`}>
              <circle cx="12" cy="12" r="9.3" fill={silver} stroke={outline} strokeWidth={sw / COIN_FRONT} />
              {!muted && <path d="M5.6 9.2A7.2 7.2 0 0 1 14.8 5.2" stroke={silverGlint} strokeWidth={(sw * 0.833) / COIN_FRONT} opacity={0.85} />}
              {shade && <circle cx="12" cy="12" r="7.2" stroke={inner} strokeWidth={fine / COIN_FRONT} strokeDasharray="0.2 1.6" opacity={0.45} />}
              <path d={SOHNE_W_PATH} fill={inner} stroke="none" />
            </g>
          </g>
        </>
      )}
    </svg>
  );
}
