import { MARK_BOX, SHADE_FROM, markHairline, markStroke } from "@/lib/engravedMark";
import { GAME_ICON_COLORS as C, type GameIconName, type GameIconSurface } from "@/lib/gameIcons";

/**
 * Lexigotchi's bespoke spot-color game-object icons (approved Parts 5 & 6 design language).
 *
 * - Draws in the same 24 × 24 box and stroke grammar as `EngravedMark` (no clipPath, no id, no
 *   gradient, no `<text>`, server-safe for SSR and OG pictures).
 * - `surface="dark"` flips the outer outline to `#f4ead2` paper and warms cream fills so icons
 *   sitting on active `bg-ink` navigation pills read like crisp die-cut enamel pins.
 * - `muted` softens accents for inactive/unstaked compact status marks.
 */
export function GameIcon({
  name,
  size = 20,
  surface = "light",
  muted = false,
  className = "",
}: {
  name: GameIconName;
  size?: number;
  surface?: GameIconSurface;
  muted?: boolean;
  className?: string;
}) {
  const shade = size >= SHADE_FROM;
  const sw = markStroke(size);
  const fine = markHairline(size);
  const dark = surface === "dark";

  const outline = dark ? C.paper : C.ink;
  const inner = C.ink;
  const paper = dark ? C.wood : C.card;
  const tile = dark ? C.wood : C.tile;
  const wood = muted ? C.stone : C.wood;
  const gold = muted ? C.mutedFill : C.gold;
  const candy = muted ? C.mutedFill : C.candy;
  const sky = muted ? C.mutedFill : C.sky;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${MARK_BOX} ${MARK_BOX}`}
      width={size}
      height={size}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      data-game-icon={name}
      style={{ flex: "none", opacity: muted ? 0.55 : undefined }}
      className={className}
    >
      {name === "pot" && (
        <>
          <ellipse cx="9.4" cy="7.4" rx="2.7" ry="1.65" fill={gold} stroke={outline} strokeWidth={sw * 0.82} />
          <ellipse cx="14.4" cy="6.5" rx="2.8" ry="1.7" fill={gold} stroke={outline} strokeWidth={sw * 0.82} />
          {!muted && (
            <>
              <ellipse cx="9.2" cy="7.1" rx="1.35" ry="0.58" fill={C.goldGlint} stroke="none" />
              <ellipse cx="14.2" cy="6.2" rx="1.45" ry="0.6" fill={C.goldGlint} stroke="none" />
            </>
          )}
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
          <path d="M18.4 1.5v3.8M16.9 3.4h3.0" stroke={outline} strokeWidth={size <= 16 ? 1.0 : 0.88} />
          {shade && <path d="M6.4 2.7v2.4M5.4 3.9h2.0" stroke={outline} strokeWidth={0.78} />}
        </>
      )}

      {name === "awake" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={tile} stroke={outline} strokeWidth={sw} />
          <circle cx="9.1" cy="7.3" r="3" fill={C.white} stroke={outline} strokeWidth={sw * 0.88} />
          <circle cx="14.9" cy="7.3" r="3" fill={C.white} stroke={outline} strokeWidth={sw * 0.88} />
          <circle cx="9.8" cy="7.7" r="1.25" fill={C.ink} stroke="none" />
          <circle cx="15.6" cy="7.7" r="1.25" fill={C.ink} stroke="none" />
          <path d="M9.1 15.6c1.3 1.8 4.5 1.8 5.8 0" stroke={inner} strokeWidth={sw * 0.92} />
        </>
      )}

      {name === "sleepy" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={tile} stroke={outline} strokeWidth={sw} />
          <circle cx="9.1" cy="7.3" r="3" fill={C.white} stroke={outline} strokeWidth={sw * 0.88} />
          <circle cx="14.9" cy="7.3" r="3" fill={C.white} stroke={outline} strokeWidth={sw * 0.88} />
          <path d="M6.2 6.8a3 3 0 0 1 5.8 0z" fill={tile} stroke={outline} strokeWidth={sw * 0.78} />
          <path d="M12 6.8a3 3 0 0 1 5.8 0z" fill={tile} stroke={outline} strokeWidth={sw * 0.78} />
          <circle cx="9.3" cy="8.6" r="1.05" fill={C.ink} stroke="none" />
          <circle cx="15.1" cy="8.6" r="1.05" fill={C.ink} stroke="none" />
          <path d="M9.5 16.4h5" stroke={inner} strokeWidth={sw * 0.92} />
        </>
      )}

      {name === "asleep" && (
        <>
          <rect x="4" y="7.2" width="16" height="14" rx="3" fill={C.stone} stroke={outline} strokeWidth={sw} />
          <circle cx="9.1" cy="7.3" r="3" fill={tile} stroke={outline} strokeWidth={sw * 0.88} />
          <circle cx="14.9" cy="7.3" r="3" fill={tile} stroke={outline} strokeWidth={sw * 0.88} />
          <path d="M7.3 8c.6.9 3 .9 3.6 0M13.1 8c.6.9 3 .9 3.6 0" stroke={inner} strokeWidth={sw * 0.85} />
          <path d="M9.3 17.3c1.2-1.2 4.2-1.2 5.4 0" stroke={inner} strokeWidth={sw * 0.92} />
          {shade && <path d="M18.3 2.4h2.7l-2.7 3h2.7" stroke={outline} strokeWidth={1.15} />}
        </>
      )}

      {name === "wake" && (
        <>
          <path d="M4.2 8.2a3.3 3.3 0 0 1 4.7-4.5l.8.8-4.7 4.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.88} />
          <path d="M19.8 8.2a3.3 3.3 0 0 0-4.7-4.5l-.8.8 4.7 4.5z" fill={candy} stroke={outline} strokeWidth={sw * 0.88} />
          <path d="M12 6.2V3.8M10.4 3.8h3.2M7.8 19.3l-1.8 2.2M16.2 19.3l1.8 2.2" stroke={outline} strokeWidth={sw} />
          <circle cx="12" cy="13.4" r="7.1" fill={paper} stroke={outline} strokeWidth={sw} />
          {shade && (
            <path d="M13.6 18.6l3.9-3.9M11.2 19.1l6.2-6.2" stroke={inner} strokeWidth={fine} opacity={0.4} />
          )}
          <path d="M12 9.4v4.1l2.8 1.6" stroke={inner} strokeWidth={sw} />
          <circle cx="12" cy="13.5" r="1" fill={C.ink} stroke="none" />
        </>
      )}

      {name === "wordCoin" && (
        <>
          <circle cx="12" cy="12" r="9.2" fill={gold} stroke={outline} strokeWidth={sw} />
          {shade && (
            <circle
              cx="12"
              cy="12"
              r="6.8"
              stroke={inner}
              strokeWidth={0.9}
              strokeDasharray="0.2 1.75"
              opacity={0.7}
            />
          )}
          <path d="M7.6 8.8L9.5 15.6L12 10.6L14.5 15.6L16.4 8.8" stroke={inner} strokeWidth={size <= 16 ? 2.1 : 1.9} />
        </>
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
          <rect x="5.4" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
          <rect x="10.15" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
          <rect x="14.9" y="9.8" width="3.7" height="4.8" rx="0.9" fill={wood} stroke={inner} strokeWidth={sw * 0.72} />
        </>
      )}
    </svg>
  );
}
